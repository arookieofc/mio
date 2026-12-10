/**
 * A committed WSL move's source rows, as this build keeps them (mover design, section 4.5). The
 * journal hides them; the `miodRetained` mark records, on the row itself, which move took it and
 * whether an older build changed it since. Only identity counts as a change, as for SSH: an older
 * build's tabs and edits inside a moved project stay in the retained rows.
 */
import type { FolderWorkspace } from '../../../../shared/folder-workspaces/folder-workspace-types'
import type { Repo } from '../../../../shared/repository/repo-types'
import '../../../../shared/wsl-move/wsl-move-cutover'
import type { WslMoveCutover } from '../../../../shared/wsl-move/wsl-move-cutover'
import type { WslMappedDrive } from '../../../../shared/wsl-move/wsl-mapped-drive-paths'
import { createUncToLinuxPathRewriter } from '../manifest-scope/wsl-move-path-rewriter'
import '../quiescence/wsl-move-scope-guard'

export type WslMoveRowKind = 'repo' | 'folder'
export type WslMoveRowRef = { kind: WslMoveRowKind; id: string }

type IdentityRow = Pick<Repo, 'id' | 'path' | 'displayName'> | FolderIdentityRow
type FolderIdentityRow = Pick<FolderWorkspace, 'id' | 'folderPath' | 'name'>

function isFolderRow(row: IdentityRow): row is FolderIdentityRow {
  return 'folderPath' in row
}

/** Id, Linux path and name: what the host's copy of the row was created from. */
function identity(row: IdentityRow, toLinux: (path: string) => string): string {
  return isFolderRow(row)
    ? JSON.stringify([row.id, toLinux(row.folderPath), row.name])
    : JSON.stringify([row.id, toLinux(row.path), row.displayName])
}

/** The local row as the move would export it today, with the mapped drives the move read. */
export function wslMoveLocalRowIdentity(
  row: IdentityRow,
  distro: string,
  mappedDrives: readonly WslMappedDrive[] = []
): string {
  const rewriter = createUncToLinuxPathRewriter(distro, mappedDrives)
  return identity(row, (path) => rewriter.path(path, 'absolute'))
}

/** The row as the move took it; null when its manifest does not carry the row. */
export function wslMoveTakenRowIdentity(
  cutover: Pick<WslMoveCutover, 'manifest'>,
  ref: WslMoveRowRef
): string | null {
  const { payload } = cutover.manifest
  const row =
    ref.kind === 'repo'
      ? payload.repositories.find((entry) => entry.id === ref.id)
      : payload.folderWorkspaces.find((entry) => entry.id === ref.id)
  // Manifest paths are already in Linux form.
  return row ? identity(row, (path) => path) : null
}

export function wslMoveScopeRefs(cutover: Pick<WslMoveCutover, 'manifest'>): WslMoveRowRef[] {
  const { scopeRepoIds, scopeFolderWorkspaceIds } = cutover.manifest.source
  return [
    ...scopeRepoIds.map((id) => ({ kind: 'repo' as const, id })),
    ...scopeFolderWorkspaceIds.map((id) => ({ kind: 'folder' as const, id }))
  ]
}

export const wslMoveRowKey = (ref: WslMoveRowRef): string => `${ref.kind}:${ref.id}`
