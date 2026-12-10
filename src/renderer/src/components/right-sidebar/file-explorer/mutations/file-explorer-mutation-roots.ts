import {
  createNormalizedPathInsideOrEqualMatcher,
  normalizeRuntimePathForComparison
} from '../../../../../../shared/file-access/cross-platform-path'
import type { TreeNode } from '../tree/file-explorer-types'

/** Moving or deleting a selected folder already handles its selected descendants. */
export function selectFileExplorerMutationRoots(nodes: readonly TreeNode[]): TreeNode[] {
  const directories = nodes
    .filter((node) => node.isDirectory)
    .map((node) => ({ node, matches: createNormalizedPathInsideOrEqualMatcher(node.path) }))
  if (!directories.length) {
    return [...nodes]
  }
  return nodes.filter((node) => {
    const candidate = normalizeRuntimePathForComparison(node.path)
    return !directories.some((other) => other.node !== node && other.matches(candidate))
  })
}
