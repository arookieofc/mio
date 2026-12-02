import type { ChangeSet, Text } from '@codemirror/state'
import { runKeyedSerializedOperation } from '../../../../../shared/concurrency/keyed-serialized-operations'
import type { OpenIdeaNavigationAction } from '../../../../../shared/rpc-contract/editor/openidea-document'
import type { OpenIdeaPosition } from '../../../../../shared/rpc-contract/editor/openidea-params'
import type { CodeDiagnostic } from '@/store/code-intelligence/code-intelligence-types'
import { sendOpenIdeaDocument as send } from './openidea-document-rpc'
import {
  createEditorRouteResolver,
  type OpenIdeaRoute,
  type OpenIdeaEditorContext
} from './openidea-editor-route'

type Lease = { handle: string; version: number; doc: Text; route: OpenIdeaRoute }
type DraftChange = { before: Text; after: Text; changes: ChangeSet }
export class OpenIdeaEditorDocument {
  private lease?: Lease
  private changes?: DraftChange
  private currentDoc?: Text
  private disposed = false
  private semanticReady = false
  private renewal?: ReturnType<typeof setTimeout>
  private diagnosticsCache?: { doc: Text; items: CodeDiagnostic[] }
  private readonly queue = new Map<string, Promise<void>>()
  readonly resolve = createEditorRouteResolver()

  constructor(private readonly context: () => OpenIdeaEditorContext) {}

  record(before: Text, after: Text, changes: ChangeSet): void {
    this.currentDoc = after
    this.diagnosticsCache = undefined
    if (!this.lease) {
      return
    }
    const pending = this.changes
    this.changes =
      pending?.after === before
        ? { before: pending.before, after, changes: pending.changes.compose(changes) }
        : { before, after, changes }
  }

  private async release(): Promise<void> {
    const lease = this.lease
    clearTimeout(this.renewal)
    this.changes = undefined
    this.lease = undefined
    this.semanticReady = false
    if (lease) {
      await send(lease.route, { kind: 'close', handle: lease.handle }).catch(() => {})
    }
  }

  private renewLater(): void {
    clearTimeout(this.renewal)
    if (this.disposed || !this.lease) {
      return
    }
    this.renewal = setTimeout(() => {
      void runKeyedSerializedOperation(this.queue, 'sync', async () => {
        const lease = this.lease
        if (!lease || this.disposed) {
          return
        }
        const reply = await send(lease.route, { kind: 'renew', handle: lease.handle })
        if (reply.kind === 'expired') {
          await this.release()
          if (this.currentDoc) {
            await this.synchronize(this.currentDoc)
          }
        }
      })
        .catch(() => {})
        .finally(() => this.renewLater())
    }, 60_000)
  }

  private async synchronize(doc: Text): Promise<Lease | null> {
    this.currentDoc ??= doc
    if (this.disposed || this.currentDoc !== doc) {
      return null
    }
    const route = await this.resolve(this.context(), doc.length)
    if (this.currentDoc !== doc || this.disposed) {
      return null
    }
    if (!route || route === 'legacy' || route.documentProtocol !== 1) {
      await this.release()
      return null
    }
    if (this.lease && JSON.stringify(this.lease.route) !== JSON.stringify(route)) {
      await this.release()
    }
    const lease = this.lease
    if (lease?.doc === doc) {
      return lease
    }
    const pending = this.changes
    if (pending?.after === doc) {
      this.changes = undefined
    }
    if (lease) {
      const changes: { from: number; to: number; insert: string }[] = []
      if (pending?.before === lease.doc && pending.after === doc) {
        pending.changes.iterChanges((from, to, _fromB, _toB, insert) =>
          changes.push({ from, to, insert: insert.toString() })
        )
      } else {
        changes.push({ from: 0, to: lease.doc.length, insert: doc.toString() })
      }
      const reply = await send(route, {
        kind: 'edit',
        handle: lease.handle,
        version: lease.version,
        changes
      })
      if (
        reply.kind === 'updated' ||
        (reply.kind === 'conflict' && reply.text === doc.toString())
      ) {
        this.lease = { ...lease, version: reply.version, doc }
        return this.lease
      }
      await this.release()
      if (reply.kind !== 'expired') {
        return null
      }
    }
    if (this.disposed || this.currentDoc !== doc) {
      return null
    }
    const opened = await send(route, { kind: 'open', text: doc.toString() })
    if (opened.kind !== 'opened') {
      return null
    }
    this.lease = { route, handle: opened.handle, version: opened.version, doc }
    this.renewLater()
    return this.lease
  }

  private async query(
    doc: Text,
    query:
      | { kind: 'complete'; pos: OpenIdeaPosition; trigger: string | null }
      | { kind: 'hover' | 'signature'; pos: OpenIdeaPosition }
      | { kind: 'navigate'; action: OpenIdeaNavigationAction; pos: OpenIdeaPosition }
      | { kind: 'diagnostics' | 'outline' }
  ) {
    const lease = await runKeyedSerializedOperation(this.queue, 'sync', () => this.synchronize(doc))
    if (!lease || this.disposed || doc !== this.currentDoc) {
      return null
    }
    const reply = await send(lease.route, {
      ...query,
      handle: lease.handle,
      version: lease.version
    })
    if ((reply.kind === 'expired' || reply.kind === 'conflict') && this.lease === lease) {
      await runKeyedSerializedOperation(this.queue, 'sync', async () => {
        if (this.lease === lease) {
          await this.release()
        }
      })
    }
    return this.disposed || this.currentDoc !== doc ? null : reply
  }

  private async navigationProvider(doc: Text) {
    const route = await this.resolve(this.context(), doc.length)
    if (
      route === 'legacy' ||
      (route && !route.navigationProtocol && route.target.kind === 'local')
    ) {
      return 'legacy' as const
    }
    if (!route || !route.navigationProtocol) {
      throw new Error('Code navigation is unavailable on the execution host')
    }
    return 'openidea' as const
  }

  async outline(doc: Text) {
    if ((await this.navigationProvider(doc)) === 'legacy') {
      return 'legacy' as const
    }
    const reply = await this.query(doc, { kind: 'outline' })
    return reply?.kind === 'outline' ? reply.items : null
  }

  get hasLoadedSemantics() {
    return this.semanticReady
  }

  async waitForSemantics(doc: Text, pos: OpenIdeaPosition): Promise<boolean> {
    if (!this.semanticReady && /\.[cm]?[jt]sx?$/i.test(this.context().filePath)) {
      // vtsls answers syntax requests while the TypeScript project is still loading.
      const deadline = Date.now() + 10_000
      let delay = 100
      while (!this.disposed && (!this.currentDoc || this.currentDoc === doc)) {
        const hover = await this.query(doc, { kind: 'hover', pos })
        if (hover?.kind !== 'hover') {
          return false
        }
        if (!hover.hover?.contents.value.includes('(loading...)')) {
          this.semanticReady = true
          break
        }
        if (Date.now() >= deadline) {
          throw new Error(
            'TypeScript is still loading the project. Try navigation again when it is ready.'
          )
        }
        await new Promise<void>((resolve) => setTimeout(resolve, delay))
        delay = Math.min(delay * 2, 800)
      }
    }
    return !this.disposed && (!this.currentDoc || this.currentDoc === doc)
  }

  async renameTarget(doc: Text, pos: OpenIdeaPosition) {
    const route = await this.resolve(this.context(), doc.length)
    if (route === 'legacy' || (route && !route.renameProtocol && route.target.kind === 'local')) {
      return 'legacy' as const
    }
    if (!route || !route.renameProtocol) {
      throw new Error('Rename is unavailable on this execution host')
    }
    if (!(await this.waitForSemantics(doc, pos))) {
      return null
    }
    const lease = await runKeyedSerializedOperation(this.queue, 'sync', () => this.synchronize(doc))
    if (!lease || this.disposed || this.currentDoc !== doc) {
      return null
    }
    const { handle, version } = lease
    const reply = await send(route, { kind: 'prepareRename', handle, version, pos })
    if (reply.kind !== 'renameRange' || !reply.range || this.currentDoc !== doc || this.disposed) {
      return null
    }
    return {
      route,
      handle,
      version,
      range: reply.range,
      isCurrent: () => !this.disposed && this.currentDoc === doc && this.lease === lease
    }
  }

  async locations(doc: Text, action: OpenIdeaNavigationAction, pos: OpenIdeaPosition) {
    if ((await this.navigationProvider(doc)) === 'legacy') {
      return 'legacy' as const
    }
    if (!(await this.waitForSemantics(doc, pos))) {
      return null
    }
    const result = await this.query(doc, { kind: 'navigate', action, pos })
    return result?.kind === 'locations' ? result : null
  }

  async complete(doc: Text, pos: OpenIdeaPosition, trigger: string | null) {
    const reply = await this.query(doc, { kind: 'complete', pos, trigger }).catch(() => null)
    return reply?.kind === 'completion' ? reply.items : null
  }

  async hover(doc: Text, pos: OpenIdeaPosition) {
    const reply = await this.query(doc, { kind: 'hover', pos }).catch(() => null)
    return reply?.kind === 'hover' ? reply.hover : undefined
  }
  async signature(doc: Text, pos: OpenIdeaPosition) {
    const reply = await this.query(doc, { kind: 'signature', pos }).catch(() => null)
    if (reply?.kind !== 'signature') {
      return undefined
    }
    if (!reply.help) {
      return null
    }
    const { signatures, activeSignature, activeParameter } = reply.help
    return {
      activeSignature,
      activeParameter,
      signatures: signatures.map((s) => ({
        label: s.label,
        documentation: s.documentation?.value ?? null,
        parameters: s.parameters.map(([from, to]) => s.label.slice(from, to))
      }))
    }
  }

  cachedDiagnostics(doc: Text): CodeDiagnostic[] | undefined {
    return this.diagnosticsCache?.doc === doc ? this.diagnosticsCache.items : undefined
  }

  async diagnostics(doc: Text) {
    const reply = await this.query(doc, { kind: 'diagnostics' }).catch(() => null)
    if (reply?.kind !== 'diagnostics' || this.currentDoc !== doc || this.disposed) {
      return null
    }
    const items = reply.items.map((item) => ({
      line: item.range.start.line + 1,
      column: item.range.start.col + 1,
      endLine: item.range.end.line + 1,
      endColumn: item.range.end.col + 1,
      severity: item.severity,
      message: item.message,
      source: item.source,
      code: item.code,
      deprecated: Boolean(item.deprecated),
      unnecessary: Boolean(item.unnecessary)
    }))
    this.diagnosticsCache = { doc, items }
    return items
  }

  close(): void {
    this.disposed = true
    this.changes = undefined
    void runKeyedSerializedOperation(this.queue, 'sync', () => this.release())
  }
}
