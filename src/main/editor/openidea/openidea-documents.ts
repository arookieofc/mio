import { OpenIdeaWorkspaceRename } from './openidea-workspace-rename'
import { randomUUID } from 'node:crypto'
import { runKeyedSerializedOperation } from '../../../shared/concurrency/keyed-serialized-operations'
import type {
  OpenIdeaCompletion,
  OpenIdeaRange
} from '../../../shared/rpc-contract/editor/openidea-params'
import type {
  OpenIdeaDiagnostic,
  OpenIdeaHover,
  OpenIdeaLocation,
  OpenIdeaOutlineItem,
  OpenIdeaSignatureHelp,
  OpenIdeaDocumentOperation,
  OpenIdeaDocumentResult
} from '../../../shared/rpc-contract/editor/openidea-document'
import type { startOpenIdeaServer } from './openidea-server'

type DocumentSnapshot = {
  id: number
  version: number
  text: string
  large: boolean
  readOnly: boolean
}
type Server = ReturnType<typeof startOpenIdeaServer>
type Lease = {
  doc: number
  path: string
  workspace: string
  lastUsed: number
  rename?: OpenIdeaWorkspaceRename
}
const LEASE_TTL_MS = 180_000

export class OpenIdeaDocuments {
  private readonly leases = new Map<string, Lease>()
  private readonly queues = new Map<string, Promise<void>>()
  private nextRequest = 1

  private nextSweep = 0

  constructor(private readonly root: string) {}

  async run(
    server: Server,
    path: string,
    op: OpenIdeaDocumentOperation,
    workspace = this.root
  ): Promise<OpenIdeaDocumentResult> {
    const now = Date.now()
    if (now >= this.nextSweep) {
      this.nextSweep = now + 60_000
      await Promise.all(
        Array.from(this.leases)
          .filter(([, lease]) => now - lease.lastUsed >= LEASE_TTL_MS)
          .map(([handle, lease]) => {
            return runKeyedSerializedOperation(this.queues, lease.path, async () => {
              if (this.leases.has(handle) && now - lease.lastUsed >= LEASE_TTL_MS) {
                this.leases.delete(handle)
                await server.invoke('doc_close', { doc: lease.doc })
              }
            })
          })
      )
    }
    // A close only consumes the caller's handle, even after the file has moved.
    const key = op.kind === 'close' ? this.leases.get(op.handle)?.path : path
    if (!key) {
      return { kind: 'expired' }
    }
    return runKeyedSerializedOperation(this.queues, key, () =>
      this.execute(server, key, op, workspace)
    )
  }

  private async execute(
    server: Server,
    path: string,
    op: OpenIdeaDocumentOperation,
    workspace: string
  ): Promise<OpenIdeaDocumentResult> {
    if (op.kind === 'open') {
      const snapshot = await server.invoke<DocumentSnapshot>('doc_open', { path })
      const occupied = [...this.leases.values()].some((lease) => lease.doc === snapshot.id)
      if (snapshot.large || snapshot.text.length > 1_000_000) {
        await server.invoke('doc_close', { doc: snapshot.id })
        throw new Error('Document exceeds the IDE text limit')
      }
      if (op.text !== snapshot.text && (occupied || snapshot.readOnly)) {
        await server.invoke('doc_close', { doc: snapshot.id })
        return { kind: 'conflict', version: snapshot.version, text: snapshot.text }
      }
      try {
        let version = snapshot.version
        if (op.text !== snapshot.text) {
          version = await server.invoke<number>('doc_edit', {
            doc: snapshot.id,
            baseVersion: version,
            changes: { changes: [{ from: 0, to: snapshot.text.length, insert: op.text }] }
          })
        }
        const handle = randomUUID()
        this.leases.set(handle, { path, workspace, doc: snapshot.id, lastUsed: Date.now() })
        return { kind: 'opened', handle, version }
      } catch (error) {
        await server.invoke('doc_close', { doc: snapshot.id }).catch(() => {})
        throw error
      }
    }
    const lease = this.leases.get(op.handle)
    if (!lease || lease.path !== path || lease.workspace !== workspace) {
      return { kind: 'expired' }
    }
    lease.lastUsed = Date.now()
    if (op.kind === 'renew') {
      return { kind: 'renewed' }
    }
    const doc = lease.doc
    if (op.kind === 'close') {
      this.leases.delete(op.handle)
      await server.invoke('doc_close', { doc })
      return { kind: 'closed' }
    }
    if (op.kind === 'renameStatus') {
      return lease.rename?.ticket === op.ticket
        ? { kind: 'renameStatus', applied: lease.rename.applied }
        : { kind: 'expired' }
    }
    if (op.kind === 'renameDraft') {
      const text =
        lease.rename?.ticket === op.ticket ? lease.rename.drafts?.get(op.draft) : undefined
      if (text === undefined || op.offset > text.length) {
        throw new Error('Rename draft has expired')
      }
      const end = op.offset + 64 * 1024
      return { kind: 'renameDraft', text: text.slice(op.offset, end), remaining: end < text.length }
    }
    if (op.kind === 'applyRename' && lease.rename?.ticket === op.ticket && lease.rename.drafts) {
      return { kind: 'renameApplied' }
    }
    const snapshot = await server.invoke<DocumentSnapshot>('doc_snapshot', { doc })
    if (snapshot.large || snapshot.text.length > 1_000_000) {
      throw new Error('Document exceeds the IDE text limit')
    }
    if (
      op.version !== snapshot.version &&
      !(op.kind === 'applyRename' && lease.rename?.ticket === op.ticket && lease.rename.applied)
    ) {
      return { kind: 'conflict', version: snapshot.version, text: snapshot.text }
    }
    switch (op.kind) {
      case 'edit': {
        let lastEnd = 0
        let length = snapshot.text.length
        for (const change of op.changes) {
          if (
            change.from < lastEnd ||
            change.from > change.to ||
            change.to > snapshot.text.length
          ) {
            throw new Error('Invalid IDE edit range')
          }
          length += change.insert.length - (change.to - change.from)
          lastEnd = change.to
        }
        if (length > 1_000_000) {
          throw new Error('Document exceeds the IDE text limit')
        }
        const version = await server.invoke<number>('doc_edit', {
          doc,
          baseVersion: op.version,
          changes: { changes: op.changes }
        })
        return { kind: 'updated', version }
      }
      case 'prepareRename':
        return {
          kind: 'renameRange',
          range: await server.invoke<OpenIdeaRange | null>('lsp_prepare_rename', {
            doc,
            pos: op.pos
          })
        }
      case 'previewRename': {
        lease.rename = undefined
        lease.rename = await OpenIdeaWorkspaceRename.preview(
          server,
          this.root,
          doc,
          op.pos,
          op.newName,
          this.nextRequest++
        )
        return lease.rename.describe()
      }
      case 'applyRename': {
        if (lease.rename?.ticket !== op.ticket) {
          throw new Error('Rename preview has expired')
        }
        const rename = lease.rename
        const retained = Array.from(new Set(op.drafts)).map((handle) => {
          const pinned = this.leases.get(handle)
          if (!pinned || pinned.workspace !== workspace || !rename.affects(pinned.path)) {
            throw new Error('Rename draft has expired. Refresh the preview.')
          }
          return { handle, doc: pinned.doc }
        })
        await rename.apply(server)
        const texts = new Map<number, string>()
        await Promise.all(
          Array.from(new Set(retained.map((pin) => pin.doc)), async (doc) => {
            const snapshot = await server.invoke<DocumentSnapshot>('doc_snapshot', { doc })
            texts.set(doc, snapshot.text)
          })
        )
        rename.drafts = new Map(retained.map(({ handle, doc }) => [handle, texts.get(doc)!]))
        return { kind: 'renameApplied' }
      }
      case 'complete': {
        const list = await server.invoke<{ items: OpenIdeaCompletion[] }>('lsp_completion', {
          doc,
          pos: op.pos,
          trigger: op.trigger,
          request: this.nextRequest++
        })
        return { kind: 'completion', items: list.items }
      }
      case 'outline':
        return {
          kind: 'outline',
          items: await server.invoke<OpenIdeaOutlineItem[]>('doc_outline', { doc })
        }
      case 'navigate': {
        if (op.action !== 'references') {
          const items = await server.invoke<OpenIdeaLocation[]>('lsp_goto', {
            doc,
            pos: op.pos,
            kind: op.action
          })
          return { kind: 'locations', items, incomplete: false }
        }
        const request = this.nextRequest++
        const result = await server.invoke<{ locations: OpenIdeaLocation[]; incomplete?: unknown }>(
          'lsp_references',
          {
            doc,
            pos: op.pos,
            request,
            includeDeclaration: true,
            projectWide: true,
            libraries: false,
            onPartial: { $channel: request }
          }
        )
        return { kind: 'locations', items: result.locations, incomplete: result.incomplete != null }
      }
      case 'hover':
        return {
          kind: 'hover',
          hover: await server.invoke<OpenIdeaHover | null>('lsp_hover', {
            doc,
            pos: op.pos,
            request: this.nextRequest++
          })
        }
      case 'signature':
        return {
          kind: 'signature',
          help: await server.invoke<OpenIdeaSignatureHelp | null>('lsp_signature_help', {
            doc,
            pos: op.pos
          })
        }
      case 'diagnostics': {
        const items = await server.invoke<OpenIdeaDiagnostic[]>('lsp_snapshot_diagnostics', {
          path,
          text: snapshot.text,
          request: this.nextRequest++
        })
        return { kind: 'diagnostics', items }
      }
    }
  }
}
