import type { DirCache, TreeNode } from './file-explorer-types'

function canCompactFolder(node: TreeNode): boolean {
  return (
    node.isDirectory &&
    !node.isSymlink &&
    !node.outsideProject &&
    node.operationOwner !== undefined &&
    node.operationOwner.kind !== 'unresolved'
  )
}

function onlyVisibleChild(children: TreeNode[], shouldHideRow: (row: TreeNode) => boolean) {
  let child: TreeNode | undefined
  for (const candidate of children) {
    if (shouldHideRow(candidate)) {
      continue
    }
    if (child) {
      return undefined
    }
    child = candidate
  }
  return child
}

/** Compact loaded, expanded parents without changing the last folder's identity or name. */
export function compactFileExplorerFolder(
  row: TreeNode,
  dirCache: Readonly<Record<string, DirCache>>,
  expanded: ReadonlySet<string>,
  shouldHideRow: (row: TreeNode) => boolean,
  isGitIgnored: (row: TreeNode) => boolean,
  keepFolderPath?: string
): TreeNode {
  let folder = row
  const names = [row.name]
  while (canCompactFolder(folder) && expanded.has(folder.path) && folder.path !== keepFolderPath) {
    const listing = dirCache[folder.path]
    if (!listing || listing.error !== undefined || listing.more) {
      break
    }
    const child = onlyVisibleChild(listing.children, shouldHideRow)
    if (!child || !canCompactFolder(child) || isGitIgnored(folder) !== isGitIgnored(child)) {
      break
    }
    const childListing = dirCache[child.path]
    const owner = JSON.stringify(folder.operationOwner)
    if (
      !childListing ||
      childListing.error !== undefined ||
      JSON.stringify(listing.operationOwner) !== owner ||
      JSON.stringify(child.operationOwner) !== owner ||
      JSON.stringify(childListing.operationOwner) !== owner
    ) {
      break
    }
    folder = child
    names.push(child.name)
  }
  return folder === row ? row : { ...folder, compactFolderLabel: names.join('/') }
}
