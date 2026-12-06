import type { AgentGenerationFailureOutput } from '../../text-generation/failures/agent-failure-output'
import { setBoundedMapEntry } from '../../../shared/collections/bounded-collection'

// Keep full CLI diagnostics local and ephemeral; persist only the sanitized failure badge.
const MAX_ENTRIES = 32
const entriesByWorktreeId = new Map<string, AgentGenerationFailureOutput>()

export function rememberBranchRenameFailureOutput(
  worktreeId: string,
  output: AgentGenerationFailureOutput | null | undefined
): void {
  // Refresh insertion order so eviction removes the least recently updated worktree.
  entriesByWorktreeId.delete(worktreeId)
  if (!output) {
    return
  }
  setBoundedMapEntry(entriesByWorktreeId, worktreeId, output, MAX_ENTRIES)
}
