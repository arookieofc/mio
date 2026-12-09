export type NativeChatBranchNodeInput = {
  sessionId: string
  /** The chat's own title; null while the host has not named it. */
  name: string | null
  parentSessionId: string | null
  /** Host-declared missing source, which outranks a gap in a partial snapshot. */
  sourceMissing?: boolean
}

export type NativeChatBranchLineageNode = {
  sessionId: string
  name: string | null
  parentSessionId: string | null
  sourceMissing: boolean
}

export type NativeChatBranchLineage = {
  /** Root first, direct parent last; empty when the chat has no readable ancestry. */
  ancestors: readonly NativeChatBranchLineageNode[]
  current: NativeChatBranchLineageNode | null
  /** Other forks of the same source, current excluded. */
  siblings: readonly NativeChatBranchLineageNode[]
  /** Forks whose source is this chat, in deterministic order. */
  children: readonly NativeChatBranchLineageNode[]
  /** A parent id that no listed node names, so its ancestors cannot be shown. */
  missingParentId: string | null
  /** Parent links that looped back; listed in first-seen order and never followed twice. */
  cycles: readonly string[]
}

const MAX_ANCESTOR_DEPTH = 64

function compareNodes(
  left: NativeChatBranchLineageNode,
  right: NativeChatBranchLineageNode
): number {
  return (
    (left.name ?? '').localeCompare(right.name ?? '') ||
    left.sessionId.localeCompare(right.sessionId)
  )
}

function nodeOf(input: NativeChatBranchNodeInput): NativeChatBranchLineageNode {
  return {
    sessionId: input.sessionId,
    name: input.name,
    parentSessionId: input.parentSessionId,
    sourceMissing: input.sourceMissing === true
  }
}

/**
 * Project the parent/sibling/child parts of fork ancestry from the chats the host has named.
 * Every walk remembers the ids it has seen, so a corrupt self-parent or loop stays finite.
 */
export function nativeChatBranchLineage(
  nodes: readonly NativeChatBranchNodeInput[],
  currentSessionId: string
): NativeChatBranchLineage {
  const byId = new Map<string, NativeChatBranchNodeInput>()
  for (const node of nodes) {
    if (node.sessionId && !byId.has(node.sessionId)) {
      byId.set(node.sessionId, node)
    }
  }
  const currentInput = byId.get(currentSessionId)
  const current = currentInput ? nodeOf(currentInput) : null
  const ancestors: NativeChatBranchLineageNode[] = []
  const visited = new Set<string>([currentSessionId])
  const cycles: string[] = []
  let parentId = current?.parentSessionId ?? null
  while (parentId && ancestors.length < MAX_ANCESTOR_DEPTH) {
    if (visited.has(parentId)) {
      cycles.push(parentId)
      break
    }
    visited.add(parentId)
    const parent = byId.get(parentId)
    if (!parent) {
      break
    }
    ancestors.push(nodeOf(parent))
    parentId = parent.parentSessionId
  }
  ancestors.reverse()

  const parentOfCurrent = current?.parentSessionId ?? null
  const siblings = parentOfCurrent
    ? [...byId.values()]
        .filter(
          (node) => node.sessionId !== currentSessionId && node.parentSessionId === parentOfCurrent
        )
        .map(nodeOf)
        .sort(compareNodes)
    : []
  const children = [...byId.values()]
    .filter(
      (node) => node.sessionId !== currentSessionId && node.parentSessionId === currentSessionId
    )
    .map(nodeOf)
    .sort(compareNodes)
  const missingParentId =
    parentOfCurrent && !byId.has(parentOfCurrent) && !current?.sourceMissing
      ? parentOfCurrent
      : null
  return { ancestors, current, siblings, children, missingParentId, cycles }
}
