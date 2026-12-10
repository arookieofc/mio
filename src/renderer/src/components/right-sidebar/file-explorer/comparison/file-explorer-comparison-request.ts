import { normalizeRuntimePathForComparison } from '../../../../../../shared/file-access/cross-platform-path'
import type { TreeNode } from '../tree/file-explorer-types'

export type FileExplorerComparisonRequest = {
  worktreeId: string
  root: string
  nodes: readonly [TreeNode, TreeNode]
}

export type FileExplorerComparisonKind = 'files' | 'folders'

export function selectExplorerComparison(nodes: readonly TreeNode[]) {
  const [first, second] = nodes
  if (
    nodes.length !== 2 ||
    !first ||
    !second ||
    first.isDirectory !== second.isDirectory ||
    nodes.some(
      (node) =>
        node.outsideProject ||
        (node.isDirectory && node.isSymlink) ||
        !node.operationOwner ||
        node.operationOwner.kind === 'unresolved'
    ) ||
    normalizeRuntimePathForComparison(first.path) === normalizeRuntimePathForComparison(second.path)
  ) {
    return null
  }
  const kind: FileExplorerComparisonKind = first.isDirectory ? 'folders' : 'files'
  return { kind, nodes: [first, second] as const }
}
