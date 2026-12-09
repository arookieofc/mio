import type { AgentStatusEntry } from '../../../../../../shared/agent-status/contracts/agent-status-types'
import { agentVerdictDisplayMark } from '../../../../../../shared/agent-status/lifecycle/agent-main-agent-verdict'
import type { GitStatusEntry } from '../../../../../../shared/git/status/git-status-types'
import type { Worktree } from '../../../../../../shared/worktree/types'
import { workspaceKindForWorktreeId } from '../../../../../../shared/agent-launch/contracts/workspace-launch-kind'

export type WorkspaceAgentState = 'working' | 'waiting' | 'failed' | 'done' | 'idle'

export type WorkspaceAgentDetail = {
  paneKey: string
  state: WorkspaceAgentState
  /** The agent's own label when it has one; the pane key only identifies the row. */
  label: string
}

export type WorkspaceCardDetails = {
  /** Git-only facts are absent for folder workspaces, which have no branch or diff. */
  kind: 'folder' | 'git-worktree'
  branch?: string
  head?: string
  /** The active review for a linked provider, already narrowed to its number. */
  review?: {
    provider: 'GitHub' | 'GitLab' | 'Bitbucket' | 'Azure DevOps' | 'Gitea'
    number: number
  }
  changedFileCount: number
  agents: readonly WorkspaceAgentDetail[]
  /** Counts stay zero for unchanged states. */
  agentCounts: Record<WorkspaceAgentState, number>
}

export function workspaceAgentState(entry: AgentStatusEntry): WorkspaceAgentState {
  if (agentVerdictDisplayMark(entry) === 'failed') {
    return 'failed'
  }
  switch (entry.state) {
    case 'working':
      return 'working'
    case 'blocked':
    case 'waiting':
      return 'waiting'
    case 'done':
      return 'done'
  }
}

function linkedReview(worktree: Worktree): WorkspaceCardDetails['review'] {
  if (worktree.linkedPR) {
    return { provider: 'GitHub', number: worktree.linkedPR }
  }
  if (worktree.linkedGitLabMR) {
    return { provider: 'GitLab', number: worktree.linkedGitLabMR }
  }
  if (worktree.linkedBitbucketPR) {
    return { provider: 'Bitbucket', number: worktree.linkedBitbucketPR }
  }
  if (worktree.linkedAzureDevOpsPR) {
    return { provider: 'Azure DevOps', number: worktree.linkedAzureDevOpsPR }
  }
  if (worktree.linkedGiteaPR) {
    return { provider: 'Gitea', number: worktree.linkedGiteaPR }
  }
  return undefined
}

/** Build the facts a card can show without hover, from real workspace, git and agent state. */
export function workspaceCardDetails(args: {
  worktree: Worktree
  statusEntries: readonly AgentStatusEntry[]
  changedEntries: readonly GitStatusEntry[] | undefined
}): WorkspaceCardDetails {
  const { worktree } = args
  const kind = workspaceKindForWorktreeId(worktree.id) === 'folder' ? 'folder' : 'git-worktree'
  const agents = args.statusEntries.map((entry) => ({
    paneKey: entry.paneKey,
    state: workspaceAgentState(entry),
    label:
      entry.orchestration?.displayName?.trim() ||
      entry.prompt?.trim() ||
      entry.agentType ||
      entry.paneKey
  }))
  const agentCounts: Record<WorkspaceAgentState, number> = {
    working: 0,
    waiting: 0,
    failed: 0,
    done: 0,
    idle: 0
  }
  for (const agent of agents) {
    agentCounts[agent.state] += 1
  }
  const review = linkedReview(worktree)
  return {
    kind,
    ...(kind === 'git-worktree'
      ? {
          ...(worktree.branch ? { branch: worktree.branch } : {}),
          ...(worktree.head ? { head: worktree.head } : {})
        }
      : {}),
    ...(review ? { review } : {}),
    changedFileCount: kind === 'git-worktree' ? (args.changedEntries?.length ?? 0) : 0,
    agents,
    agentCounts
  }
}

/** A card's own filter: hide rows that do not match the chosen state. */
export function filterEntriesByAgentState<T extends AgentStatusEntry>(
  entries: readonly T[],
  state: WorkspaceAgentState | undefined
): T[] {
  return state === undefined
    ? [...entries]
    : entries.filter((entry) => workspaceAgentState(entry) === state)
}

export const WORKSPACE_CARD_PINNED_STORAGE_KEY = 'mio.workspaceBoard.cardDetailsPinned'

export function readWorkspaceCardPinned(): boolean {
  try {
    return window.localStorage.getItem(WORKSPACE_CARD_PINNED_STORAGE_KEY) === 'true'
  } catch {
    return false
  }
}

export function writeWorkspaceCardPinned(pinned: boolean): void {
  try {
    window.localStorage.setItem(WORKSPACE_CARD_PINNED_STORAGE_KEY, String(pinned))
  } catch {
    // Best effort: losing the write only means the next card starts folded.
  }
}
