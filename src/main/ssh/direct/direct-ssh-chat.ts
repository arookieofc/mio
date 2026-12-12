import type { StructuredAgentLaunchSources } from '../../runtime/agent-session/launch/structured-agent-launch-composition'
import type { AgentSessionRecord } from '../../../shared/agent-session/lifecycle/agent-session-record'
import { createHash } from 'node:crypto'
import { mkdir } from 'node:fs/promises'
import { join } from 'node:path'
import {
  getRepoDialableSshTargetId,
  getSshTargetIdForExecutionHost,
  type ExecutionHostId
} from '../../../shared/execution-host/execution-host'
import { getRepoMainWorktreeId, splitWorktreeIdForFilesystem } from '../../../shared/worktree/id'
import type { Repo } from '../../../shared/repository/repo-types'
import { getProfileUserDataPath } from '../../mio-profiles/profile-storage-paths'
import { isDirectSshTarget } from './direct-ssh-workspace'

export function directChatTarget(host: ExecutionHostId) {
  const id = getSshTargetIdForExecutionHost(host)
  return id && isDirectSshTarget(id) ? id : null
}

export function directChatWorkspace(repos: readonly Repo[], workspaceId: string) {
  const parsed = splitWorktreeIdForFilesystem(workspaceId)
  if (!parsed) {
    return null
  }
  const rows = repos.filter((row) => row.id === parsed.repoId)
  const repo = rows[0]
  if (!repo) {
    return null
  }
  const id = getRepoDialableSshTargetId(repo)
  if (!rows.some((row) => row.directSsh)) {
    return null
  }
  if (!id || !repo.directSsh) {
    throw new Error('SSH project is unavailable')
  }
  if (rows.length !== 1 || !isDirectSshTarget(id) || workspaceId !== getRepoMainWorktreeId(repo)) {
    throw new Error('SSH project is unavailable')
  }
  return { id, root: repo.path }
}

export async function chatWorkingDirectory(target: {
  executionHostId: ExecutionHostId
  worktree: { id: string; path: string }
}) {
  const id = directChatTarget(target.executionHostId)
  if (!id) {
    if (getSshTargetIdForExecutionHost(target.executionHostId)) {
      throw new Error('SSH project is unavailable')
    }
    return target.worktree.path
  }
  const hash = createHash('sha256')
    .update(JSON.stringify([id, target.worktree.id]))
    .digest('hex')
  const cwd = join(getProfileUserDataPath(), 'ssh-chat', hash)
  await mkdir(cwd, { recursive: true, mode: 0o700 })
  return cwd
}

export function directChatLaunch(
  sources: StructuredAgentLaunchSources,
  record: AgentSessionRecord
) {
  const workspace = () => sources.directWorkspace?.(record.location.workspaceId)
  const direct = workspace()
  if (!direct) {
    return null
  }
  if ((record.provider !== 'claude' && record.provider !== 'codex') || record.launchDirectory) {
    throw new Error('Use a new Codex or Claude chat for this SSH project.')
  }
  return {
    async tools() {
      const { directChatTools } = await import('./direct-ssh-tools')
      return directChatTools(record.provider, direct, () => {
        const current = sources.store.requireWritableRecord(record.sessionId)
        const target = workspace()
        return (
          current.lease.claimStatus === 'live' &&
          current.lease.runtimeFence === record.lease.runtimeFence &&
          target?.id === direct.id &&
          target.root === direct.root
        )
      })
    }
  }
}
