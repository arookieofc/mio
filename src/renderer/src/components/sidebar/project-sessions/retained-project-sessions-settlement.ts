import type { AppState } from '@/store/types'
import { entryWithRuntimeOrchestration } from '@/components/sidebar/workspace-card/activity/worktree-agent-row-orchestration'
import {
  findIndexedRepoOwnerForHost,
  resolveQualifiedIndexedRepoOwnerForHost
} from '@/lib/workspace/ownership/repo-owner-index'
import {
  isResumableTuiAgent,
  type AgentProviderSessionMetadata
} from '../../../../../shared/agent-session/lifecycle/agent-session-resume'
import type { AgentChildWorkView } from '../../../../../shared/agent-status/child-work/agent-status-child-work-view'
import type {
  AgentStatusEntry,
  AgentStatusOrchestrationContext,
  AgentType
} from '../../../../../shared/agent-status/contracts/agent-status-types'
import {
  AI_VAULT_AGENTS,
  type AiVaultAgent
} from '../../../../../shared/ai-vault/contracts/ai-vault-types'
import {
  toRuntimeExecutionHostId,
  type ExecutionHostId
} from '../../../../../shared/execution-host/execution-host'
import type { Repo } from '../../../../../shared/repository/repo-types'
import type { Worktree } from '../../../../../shared/worktree/types'
import type { RetainedProjectSessionResume } from './retained-project-sessions-registry'

const aiVaultAgentSet: ReadonlySet<string> = new Set(AI_VAULT_AGENTS)

function isAiVaultAgent(agent: string): agent is AiVaultAgent {
  return aiVaultAgentSet.has(agent)
}

export function resolveRetainedWorktreeAndRepo(
  state: AppState,
  worktreeId: string,
  executionHostId: ExecutionHostId
): { worktree: Worktree; repo: Repo | null } | null {
  const worktree =
    state.getKnownWorktreeById(worktreeId, executionHostId) ??
    state.getKnownWorktreeById(worktreeId)
  if (!worktree) {
    return null
  }
  const repoHostId = worktree.runtimeOwnerEnvironmentId
    ? toRuntimeExecutionHostId(worktree.runtimeOwnerEnvironmentId)
    : executionHostId
  const repo =
    resolveQualifiedIndexedRepoOwnerForHost(state.repos, worktree.repoId, repoHostId).kind ===
    'resolved'
      ? findIndexedRepoOwnerForHost<Repo>(state.repos, worktree.repoId, repoHostId)
      : null
  return { worktree, repo }
}

function settleChildWorkForRetention(child: AgentChildWorkView): AgentChildWorkView {
  const settledState =
    child.state === 'working' ||
    child.state === 'monitoring' ||
    child.state === 'waiting' ||
    child.state === 'blocked'
      ? 'done'
      : child.state
  return {
    ...child,
    state: settledState,
    membership: 'settled',
    stoppable: false,
    ...(child.membership === 'settled' ? {} : { outcome: child.outcome ?? 'succeeded' })
  }
}

export function settleStatusEntryForRetention(
  entry: AgentStatusEntry,
  runtimeOrchestration: Record<string, AgentStatusOrchestrationContext>
): AgentStatusEntry {
  const withOrchestration = entryWithRuntimeOrchestration(entry, runtimeOrchestration)
  const settledChildren = withOrchestration.children?.map(settleChildWorkForRetention)
  const settledSubagents = withOrchestration.subagents?.map((subagent) => ({
    ...subagent,
    state: 'idle' as const
  }))
  const settledMainAgent = withOrchestration.mainAgent
    ? { ...withOrchestration.mainAgent, state: 'done' as const }
    : undefined
  const settled: AgentStatusEntry = {
    ...withOrchestration,
    state: 'done',
    ...(settledMainAgent ? { mainAgent: settledMainAgent } : {}),
    ...(settledChildren ? { children: settledChildren } : {}),
    ...(settledSubagents ? { subagents: settledSubagents } : {})
  }
  delete settled.workingMode
  return settled
}

export function buildRetainedTerminalResume(args: {
  worktreeId: string
  agentType: AgentType
  providerSession: AgentProviderSessionMetadata | undefined
  cwd: string | undefined
  executionHostId: ExecutionHostId
  paneTitle: string
}): RetainedProjectSessionResume {
  const { worktreeId, agentType, providerSession, cwd, executionHostId, paneTitle } = args
  if (isAiVaultAgent(agentType) && isResumableTuiAgent(agentType) && providerSession?.id) {
    return {
      kind: 'cli-terminal',
      worktreeId,
      agent: agentType,
      providerSession,
      ...(cwd ? { cwd } : {}),
      executionHostId,
      title: paneTitle
    }
  }
  return {
    kind: 'terminal-launch',
    worktreeId,
    agent: agentType,
    ...(cwd ? { cwd } : {}),
    executionHostId,
    title: paneTitle
  }
}
