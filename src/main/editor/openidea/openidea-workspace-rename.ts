import { randomUUID } from 'node:crypto'
import { isAbsolute, relative } from 'node:path'
import type {
  OpenIdeaRenameFile,
  OpenIdeaRenamePreview
} from '../../../shared/rpc-contract/editor/openidea-document'
import { canonicalProjectPath } from './openidea-project-path'
import type { startOpenIdeaServer } from './openidea-server'

type Server = ReturnType<typeof startOpenIdeaServer>
type FileOperation =
  | (OpenIdeaRenameFile & { kind: 'edit'; version?: number | null })
  | { kind: 'rename' | 'create' | 'delete' }
type WorkspaceEdit = { files: FileOperation[]; preconditions: { path: string; hash: string }[] }
type RenameResult = { edit: WorkspaceEdit; incomplete: string | null }

export class OpenIdeaWorkspaceRename {
  readonly ticket = randomUUID()
  applied = false
  drafts?: ReadonlyMap<string, string>

  private constructor(
    private readonly root: string,
    private readonly edit: WorkspaceEdit,
    private readonly canonical: Map<string, string>,
    readonly files: OpenIdeaRenameFile[]
  ) {}

  static async preview(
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
    const canonical = new Map<string, string>()
    const files = new Map<string, OpenIdeaRenameFile>()
    for (const file of result.edit.files) {
      if (file.kind !== 'edit') {
        throw new Error(
          'This rename also changes files or directories. Resource operations are not supported yet.'
        )
      }
      if (!isAbsolute(file.path)) {
        throw new Error('Rename target has no absolute workspace path')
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
    for (const condition of result.edit.preconditions) {
      const path = await canonicalProjectPath(root, condition.path)
      canonical.set(condition.path, path)
      if (condition.hash) {
        checked.add(path)
      }
    }
    if (Array.from(canonical.values()).some((path) => !checked.has(path))) {
      throw new Error('Rename preview is missing a file version')
    }
    return new OpenIdeaWorkspaceRename(root, result.edit, canonical, Array.from(files.values()))
  }

  affects(path: string): boolean {
    return this.files.some((file) => relative(this.root, path) === file.path)
  }

  describe(): OpenIdeaRenamePreview {
    return { kind: 'renamePreview', ticket: this.ticket, files: this.files }
  }

  async apply(server: Server): Promise<void> {
    if (this.applied) {
      return
    }
    for (const [path, expected] of this.canonical) {
      if ((await canonicalProjectPath(this.root, path)) !== expected) {
        throw new Error('Rename target moved. Refresh the preview.')
      }
    }
    // OpenIDEA checks the original fingerprints and applies the entire edit with rollback.
    await server.invoke('apply_workspace_edit', { edit: this.edit })
    this.applied = true
  }
}
