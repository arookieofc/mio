import { OpenIdeaCompletionList } from './openidea-completion-list'
import { queryHierarchy } from './openidea-hierarchy'
import { queryOpenIdeaDocument } from './openidea-document-queries'
import {
  OpenIdeaWorkspaceEdit,
  commitDocumentEdit,
  readWorkspaceEditDraft
} from './openidea-workspace-edit'
import { OpenIdeaQuickFixes } from './openidea-quick-fixes'
import { randomUUID } from 'node:crypto'
import { runKeyedSerializedOperation } from '../../../shared/concurrency/keyed-serialized-operations'
import type { OpenIdeaRange } from '../../../shared/rpc-contract/editor/openidea-params'
import type {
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
  edit?: OpenIdeaWorkspaceEdit
  fixes?: OpenIdeaQuickFixes
  completions?: OpenIdeaCompletionList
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

  async retainInspectionDraft(server: Server, workspace: string, handle: string, version: number) {
    const lease = this.leases.get(handle)
    if (!lease || lease.workspace !== workspace) {
      throw new Error('The inspection draft expired.')
    }
    return runKeyedSerializedOperation(this.queues, lease.path, async () => {
      if (this.leases.get(handle) !== lease) {
        throw new Error('The inspection draft expired.')
      }
      const snapshot = await server.invoke<DocumentSnapshot>('doc_open', { path: lease.path })
      if (snapshot.id !== lease.doc || snapshot.version !== version) {
        await server.invoke('doc_close', { doc: snapshot.id })
        throw new Error('A draft changed. Inspect the workspace again.')
      }
      return snapshot.id
    })
  }

  private async execute(
    server: Server,
    path: string,
    op: OpenIdeaDocumentOperation,
    workspace: string
  ): Promise<OpenIdeaDocumentResult> {
    if (op.kind === 'inspectCalls' || op.kind === 'inspectTypes') {
      const opened = await server.invoke<DocumentSnapshot>('doc_open', { path })
      try {
        if (opened.large || opened.text.length > 1_000_000) {
          throw new Error('Document exceeds the IDE text limit')
        }
        return await queryHierarchy(server, opened.id, op, this.nextRequest++)
      } finally {
        await server.invoke('doc_close', { doc: opened.id })
      }
    }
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
      for (const handle of op.drafts ?? []) {
        const pin = this.leases.get(handle)
        if (pin?.workspace === workspace) {
          pin.lastUsed = lease.lastUsed
        }
      }
      return { kind: 'renewed' }
    }
    const doc = lease.doc
    if (op.kind === 'close') {
      this.leases.delete(op.handle)
      await server.invoke('doc_close', { doc })
      return { kind: 'closed' }
    }
    const edit = 'ticket' in op && lease.edit?.ticket === op.ticket ? lease.edit : undefined
    if (
      op.kind === 'workspaceEditStatus' ||
      op.kind === 'undoWorkspaceEdit' ||
      op.kind === 'renameStatus'
    ) {
      if (!edit) {
        return { kind: 'expired' }
      }
      if (op.kind === 'undoWorkspaceEdit' && !(edit.phase === 'undone' && edit.drafts)) {
        await commitDocumentEdit(server, edit, this.queues, this.leases, workspace, op.drafts, true)
      }
      return op.kind === 'renameStatus'
        ? { kind: 'renameStatus', applied: edit.applied }
        : edit.status()
    }
    if (op.kind === 'renameDraft' || op.kind === 'workspaceEditDraft') {
      return readWorkspaceEditDraft(lease.edit, op)
    }
    const committed =
      (op.kind === 'applyRename' || op.kind === 'applyWorkspaceEdit') && edit?.applied
    if (committed && edit.drafts) {
      return op.kind === 'applyRename' ? { kind: 'renameApplied' } : edit.status()
    }
    const snapshot = await server.invoke<DocumentSnapshot>('doc_snapshot', { doc })
    if (snapshot.large || snapshot.text.length > 1_000_000) {
      throw new Error('Document exceeds the IDE text limit')
    }
    if (op.version !== snapshot.version && !committed) {
      return { kind: 'conflict', version: snapshot.version, text: snapshot.text }
    }
    switch (op.kind) {
      case 'complete': {
        const request = this.nextRequest++
        const list = await OpenIdeaCompletionList.open(server, doc, op, request, this.root)
        lease.completions = typeof list === 'string' ? undefined : list
        return typeof list === 'string'
          ? { kind: 'completion', items: [], unavailable: list }
          : list.describe()
      }
      case 'resolveCompletion': {
        const item = await lease.completions?.resolve(server, doc, op)
        return { kind: 'resolvedCompletion', item: item ?? null }
      }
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
        lease.completions = undefined
        return { kind: 'updated', version }
      }
      case 'quickFixes': {
        lease.fixes = new OpenIdeaQuickFixes(op.version)
        return { kind: 'quickFixes', actions: await lease.fixes.list(server, doc, op.range) }
      }
      case 'previewQuickFix': {
        if (!lease.fixes) {
          throw new Error('The list of fixes has expired.')
        }
        const { edit, hasCommand } = await lease.fixes.preview(
          server,
          this.root,
          doc,
          op.version,
          op.action
        )
        lease.edit = edit
        return { kind: 'workspaceEditPreview', ticket: edit.ticket, files: edit.files, hasCommand }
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
        lease.edit = undefined
        lease.edit = await OpenIdeaWorkspaceEdit.rename(
          server,
          this.root,
          doc,
          op.pos,
          op.newName,
          this.nextRequest++
        )
        return lease.edit.describe()
      }
      case 'applyRename':
      case 'applyWorkspaceEdit': {
        if (!edit) {
          throw new Error('The workspace edit preview has expired.')
        }
        await commitDocumentEdit(
          server,
          edit,
          this.queues,
          this.leases,
          workspace,
          op.drafts ?? [],
          false
        )
        return op.kind === 'applyRename' ? { kind: 'renameApplied' } : edit.status()
      }
      case 'callHierarchy':
      case 'typeHierarchy':
      case 'inlayHints':
      case 'outline':
      case 'navigate':
      case 'hover':
      case 'signature':
      case 'diagnostics':
      case 'format':
      case 'organizeImports':
        return queryOpenIdeaDocument(server, doc, path, snapshot.text, op, this.nextRequest++)
    }
  }
}
