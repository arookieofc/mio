import { runKeyedSerializedOperation } from '../../../shared/concurrency/keyed-serialized-operations'
import { randomUUID } from 'node:crypto'
import { isAbsolute, relative, resolve } from 'node:path'
import type {
  OpenIdeaEditStatus,
  OpenIdeaDocumentOperation,
  OpenIdeaRenameFile,
  OpenIdeaRenamePreview
} from '../../../shared/rpc-contract/editor/openidea-document'
import { canonicalProjectPath } from './openidea-project-path'
import { openIdeaErrorDetails, type startOpenIdeaServer } from './openidea-server'
import type {
  OpenIdeaEditTransition,
  OpenIdeaResourcePreview
} from '../../../shared/rpc-contract/editor/openidea-workspace-edit'

import {
  prepareWorkspaceResourceEdit,
  type WorkspaceEdit,
  type WorkspaceResourceEdit
} from './openidea-workspace-resource-edit'

export type { WorkspaceEdit } from './openidea-workspace-resource-edit'
const historyLifetimeMs = 15 * 60_000
type Server = ReturnType<typeof startOpenIdeaServer>
type RenameResult = { edit: WorkspaceEdit; incomplete: string | null }

export class OpenIdeaWorkspaceEdit {
  readonly ticket = randomUUID()
  phase: OpenIdeaEditStatus['phase'] = 'preview'
  private historyId?: number
  private historyUntil?: number
  get expired() {
    return this.phase !== 'preview' && this.historyId === undefined
  }

  retainHistory() {
    if (this.historyId !== undefined) {
      this.historyUntil ??= Date.now() + historyLifetimeMs
    }
    return this.historyUntil ?? 0
  }
  get applied() {
    return this.phase === 'applied'
  }
  status(): OpenIdeaEditStatus {
    const remaining = (this.historyUntil ?? 0) - Date.now()
    return {
      kind: 'workspaceEditStatus',
      phase: this.phase,
      canUndo: this.applied && this.historyId !== undefined,
      ...(remaining > 0 && this.historyId !== undefined ? { historyRemainingMs: remaining } : {})
    }
  }
  drafts?: ReadonlyMap<string, string>

  private constructor(
    private readonly root: string,
    private readonly edit: WorkspaceEdit,
    private readonly canonical: Map<string, string>,
    readonly files: OpenIdeaRenameFile[],
    private readonly resource?: WorkspaceResourceEdit
  ) {}

  static async rename(
    server: Server,
    root: string,
    doc: number,
    pos: { line: number; col: number },
    newName: string,
    request: number,
    resourcePreview?: OpenIdeaResourcePreview
  ) {
    const result = await server.invoke<RenameResult>('lsp_rename', { doc, pos, newName, request })
    if (result.incomplete || !result.edit.files.length) {
      throw new Error(
        result.incomplete
          ? 'Rename is incomplete. Refresh the preview after indexing finishes.'
          : 'No symbol edits were found.'
      )
    }
    return OpenIdeaWorkspaceEdit.prepare(root, result.edit, resourcePreview)
  }

  static async prepare(
    root: string,
    edit: WorkspaceEdit,
    resourcePreview?: OpenIdeaResourcePreview
  ) {
    if (!edit.files.length) {
      throw new Error('The action has no text edits.')
    }
    if (resourcePreview && edit.files.some((file) => file.kind !== 'edit')) {
      const resource = await prepareWorkspaceResourceEdit(root, edit, resourcePreview)
      return new OpenIdeaWorkspaceEdit(root, edit, new Map(), resource.files, resource)
    }
    const canonical = new Map<string, string>()
    const files = new Map<string, OpenIdeaRenameFile>()
    for (const file of edit.files) {
      if (file.kind !== 'edit') {
        throw new Error('This client cannot preview changes that create, move, or delete files.')
      }
      if (!isAbsolute(file.path)) {
        throw new Error('Edit target has no absolute workspace path')
      }
      const path = await canonicalProjectPath(root, file.path)
      canonical.set(file.path, path)
      const entry = files.get(path)
      if (entry) {
        for (const edit of file.edits) {
          entry.edits.push(edit)
        }
      } else {
        files.set(path, { path: relative(root, path), edits: [...file.edits] })
      }
    }
    const checked = new Set<string>()
    for (const condition of edit.preconditions) {
      const path = await canonicalProjectPath(root, condition.path)
      canonical.set(condition.path, path)
      if (condition.hash) {
        checked.add(path)
      }
    }
    if (Array.from(canonical.values()).some((path) => !checked.has(path))) {
      throw new Error('Edit preview is missing a file version')
    }
    return new OpenIdeaWorkspaceEdit(root, edit, canonical, Array.from(files.values()))
  }

  affects(path: string): boolean {
    return this.files.some((file) => relative(this.root, path) === file.path)
  }

  affectsResource(path: string): boolean {
    return this.resource?.affectsResource(path) ?? false
  }

  describe(): OpenIdeaRenamePreview {
    return {
      kind: 'renamePreview',
      ticket: this.ticket,
      files: this.files,
      steps: this.resource?.steps
    }
  }

  private async checkPaths() {
    if (this.resource) {
      return this.resource.checkPaths(this.applied)
    }
    for (const [path, expected] of this.canonical) {
      if ((await canonicalProjectPath(this.root, path)) !== expected) {
        throw new Error('The edit target moved. Refresh the preview.')
      }
    }
  }

  async restore(server: Server, direction: 'undo' | 'redo') {
    const redo = direction === 'redo'
    if (this.historyId === undefined || (redo && (this.historyUntil ?? 0) <= Date.now())) {
      throw new Error('The workspace edit history has expired.')
    }
    const phase = redo ? 'applied' : 'undone'
    if (this.phase === phase) {
      return
    }
    if (this.phase === 'preview') {
      throw new Error('Apply the workspace edit before restoring its history.')
    }
    await this.checkPaths()
    try {
      await server.invoke(redo ? 'redo_workspace_edit' : 'undo_workspace_edit', {
        id: this.historyId
      })
    } catch (error) {
      if (openIdeaErrorDetails(error)?.kind === 'not_found') {
        this.historyId = undefined
      }
      throw error
    }
    this.phase = phase
    this.drafts = undefined
  }

  async apply(server: Server): Promise<void> {
    if (this.applied) {
      return
    }
    if (this.phase !== 'preview') {
      throw new Error('This edit has already been undone.')
    }
    await this.checkPaths()
    // OpenIDEA checks the original fingerprints and applies the entire edit with rollback.
    const paths = new Set(this.files.map((f) => resolve(this.root, f.path)))
    const received: number[] = []
    const listener = server.onEvent<{
      type: string
      id: number
      paths: string[]
      moves: { from: string; to: string }[]
      byAgent: boolean
    }>(({ event, window }) => {
      if (
        window === 'main' &&
        event.type === 'workspaceEditApplied' &&
        !event.byAgent &&
        (this.resource
          ? this.resource.matchesReceipt(event.paths, event.moves)
          : !event.moves.length &&
            event.paths.length === paths.size &&
            event.paths.every((path) => paths.has(resolve(path))))
      ) {
        received.push(event.id)
      }
    })
    try {
      await server.invoke('apply_workspace_edit', { edit: this.edit })
      this.phase = 'applied'
      if (received.length === 1) {
        this.historyId = received[0]
      }
    } finally {
      listener.dispose()
    }
  }
}

export function readWorkspaceEditDraft(
  edit: OpenIdeaWorkspaceEdit | undefined,
  op: Extract<OpenIdeaDocumentOperation, { kind: 'renameDraft' | 'workspaceEditDraft' }>
) {
  const text = edit?.ticket === op.ticket ? edit.drafts?.get(op.draft) : undefined
  if (text === undefined || op.offset > text.length) {
    throw new Error('The workspace draft has expired')
  }
  const end = op.offset + 64 * 1024
  return { kind: op.kind, text: text.slice(op.offset, end), remaining: end < text.length }
}

export function commitDocumentEdit(
  server: Server,
  edit: OpenIdeaWorkspaceEdit,
  queues: Map<string, Promise<void>>,
  leases: ReadonlyMap<string, { workspace: string; doc: number; path: string }>,
  workspace: string,
  draftHandles: string[],
  transition: OpenIdeaEditTransition
) {
  return runKeyedSerializedOperation(queues, 'workspace-edit', async () => {
    const retained = Array.from(new Set(draftHandles)).map((handle) => {
      const pinned = leases.get(handle)
      if (
        !pinned ||
        pinned.workspace !== workspace ||
        !edit.affects(pinned.path) ||
        edit.affectsResource(pinned.path)
      ) {
        throw new Error('The workspace draft has expired. Refresh the preview.')
      }
      return { handle, doc: pinned.doc }
    })
    await (transition === 'apply' ? edit.apply(server) : edit.restore(server, transition))
    const texts = new Map<number, string>()
    await Promise.all(
      Array.from(new Set(retained.map((pin) => pin.doc)), async (doc) => {
        const snapshot = await server.invoke<{ text: string }>('doc_snapshot', { doc })
        texts.set(doc, snapshot.text)
      })
    )
    edit.drafts = new Map(retained.map(({ handle, doc }) => [handle, texts.get(doc)!]))
  })
}
