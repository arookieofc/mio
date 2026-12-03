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
import type { startOpenIdeaServer } from './openidea-server'

type Server = ReturnType<typeof startOpenIdeaServer>
type FileOperation =
  | (OpenIdeaRenameFile & { kind: 'edit'; version?: number | null })
  | { kind: 'rename' | 'create' | 'delete' }
export type WorkspaceEdit = {
  files: FileOperation[]
  preconditions: { path: string; hash: string }[]
}
type RenameResult = { edit: WorkspaceEdit; incomplete: string | null }

export class OpenIdeaWorkspaceEdit {
  readonly ticket = randomUUID()
  phase: OpenIdeaEditStatus['phase'] = 'preview'
  private historyId?: number
  get applied() {
    return this.phase === 'applied'
  }
  status(): OpenIdeaEditStatus {
    return {
      kind: 'workspaceEditStatus',
      phase: this.phase,
      canUndo: this.applied && this.historyId !== undefined
    }
  }
  drafts?: ReadonlyMap<string, string>

  private constructor(
    private readonly root: string,
    private readonly edit: WorkspaceEdit,
    private readonly canonical: Map<string, string>,
    readonly files: OpenIdeaRenameFile[]
  ) {}

  static async rename(
    server: Server,
    root: string,
    doc: number,
    pos: { line: number; col: number },
    newName: string,
    request: number
  ) {
    const result = await server.invoke<RenameResult>('lsp_rename', { doc, pos, newName, request })
    if (result.incomplete || !result.edit.files.length) {
      throw new Error(
        result.incomplete
          ? 'Rename is incomplete. Refresh the preview after indexing finishes.'
          : 'No symbol edits were found.'
      )
    }
    return OpenIdeaWorkspaceEdit.prepare(root, result.edit)
  }

  static async prepare(root: string, edit: WorkspaceEdit) {
    if (!edit.files.length) {
      throw new Error('The action has no text edits.')
    }
    const canonical = new Map<string, string>()
    const files = new Map<string, OpenIdeaRenameFile>()
    for (const file of edit.files) {
      if (file.kind !== 'edit') {
        throw new Error(
          'This edit also changes files or directories. Resource operations are not supported yet.'
        )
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

  describe(): OpenIdeaRenamePreview {
    return { kind: 'renamePreview', ticket: this.ticket, files: this.files }
  }

  private async checkPaths() {
    for (const [path, expected] of this.canonical) {
      if ((await canonicalProjectPath(this.root, path)) !== expected) {
        throw new Error('The edit target moved. Refresh the preview.')
      }
    }
  }

  async undo(server: Server) {
    if (this.phase === 'undone') {
      return
    }
    if (!this.applied || this.historyId === undefined) {
      throw new Error('Undo is unavailable for this workspace edit.')
    }
    await this.checkPaths()
    await server.invoke('undo_workspace_edit', { id: this.historyId })
    this.phase = 'undone'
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
      moves: unknown[]
      byAgent: boolean
    }>(({ event, window }) => {
      if (
        window === 'main' &&
        event.type === 'workspaceEditApplied' &&
        !event.byAgent &&
        !event.moves.length &&
        event.paths.length === paths.size &&
        event.paths.every((path) => paths.has(resolve(path)))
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
  undo: boolean
) {
  return runKeyedSerializedOperation(queues, 'workspace-edit', async () => {
    const retained = Array.from(new Set(draftHandles)).map((handle) => {
      const pinned = leases.get(handle)
      if (!pinned || pinned.workspace !== workspace || !edit.affects(pinned.path)) {
        throw new Error('The workspace draft has expired. Refresh the preview.')
      }
      return { handle, doc: pinned.doc }
    })
    await (undo ? edit.undo(server) : edit.apply(server))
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
