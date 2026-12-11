import { afterEach, describe, expect, it } from 'vitest'
import {
  canResumeAiVaultSessionOnTarget,
  getAiVaultResumeWorkspaceExecutionHostId,
  getAiVaultResumeWorkspaceTargetStatus
} from '../../../../../../shared/ai-vault/resume/ai-vault-resume-target'
import { resolveAiVaultSessionWorktreeInfo } from '../../../../../../shared/ai-vault/session-display/ai-vault-session-worktree'
import {
  LOCAL_EXECUTION_HOST_ID,
  toRuntimeExecutionHostId
} from '../../../../../../shared/execution-host/execution-host'
import { setLocalProxyRuntimeEnvironmentId } from '../../../../../../shared/execution-host/local-proxy-runtime-environment'
import { resolveAiVaultHostScopeDefaults } from './ai-vault-host-scope'

describe('AiVault resume target local-proxy equivalence and remote isolation', () => {
  afterEach(() => {
    setLocalProxyRuntimeEnvironmentId(undefined)
  })

  it('resolves Tauri local-proxy and remote worktrees, host scope defaults, worktree matching, and resume eligibility', () => {
    setLocalProxyRuntimeEnvironmentId('web-local-proxy')
    const localProxyHost = toRuntimeExecutionHostId('web-local-proxy')
    const remoteHost = toRuntimeExecutionHostId('web-remote')

    const catalog = {
      folderWorkspaces: [],
      projectGroups: [],
      repos: [
        { id: 'repo-local', path: '/code/app', executionHostId: localProxyHost },
        { id: 'repo-remote', path: '/srv/app', executionHostId: remoteHost }
      ],
      findWorktree: (id: string) =>
        id === 'wt-local'
          ? {
              hostId: LOCAL_EXECUTION_HOST_ID,
              repoId: 'repo-local',
              runtimeOwnerEnvironmentId: 'web-local-proxy'
            }
          : id === 'wt-remote'
            ? {
                hostId: LOCAL_EXECUTION_HOST_ID,
                repoId: 'repo-remote',
                runtimeOwnerEnvironmentId: 'web-remote'
              }
            : undefined
    }

    expect(getAiVaultResumeWorkspaceExecutionHostId(catalog, 'wt-local')).toBe(localProxyHost)
    expect(getAiVaultResumeWorkspaceTargetStatus(catalog, 'wt-local')).toBe('runtime')
    expect(getAiVaultResumeWorkspaceExecutionHostId(catalog, 'wt-remote')).toBe(remoteHost)
    expect(getAiVaultResumeWorkspaceTargetStatus(catalog, 'wt-remote')).toBe('runtime')

    expect(resolveAiVaultHostScopeDefaults(localProxyHost, 'wt-local')).toEqual({
      activeExecutionHostScope: null,
      defaultExecutionHostScope: LOCAL_EXECUTION_HOST_ID
    })
    expect(resolveAiVaultHostScopeDefaults(remoteHost, 'wt-remote')).toEqual({
      activeExecutionHostScope: remoteHost,
      defaultExecutionHostScope: remoteHost
    })

    expect(
      canResumeAiVaultSessionOnTarget({
        sessionFilePath: '/home/user/.claude/s.jsonl',
        sessionExecutionHostId: localProxyHost,
        targetStatus: 'local',
        targetExecutionHostId: LOCAL_EXECUTION_HOST_ID,
        targetWslDistro: null
      })
    ).toBe(true)
    expect(
      canResumeAiVaultSessionOnTarget({
        sessionFilePath: '/home/user/.claude/s.jsonl',
        sessionExecutionHostId: LOCAL_EXECUTION_HOST_ID,
        targetStatus: 'runtime',
        targetExecutionHostId: localProxyHost
      })
    ).toBe(true)
    expect(
      canResumeAiVaultSessionOnTarget({
        sessionFilePath: '/srv/.claude/s.jsonl',
        sessionExecutionHostId: remoteHost,
        targetStatus: 'local',
        targetExecutionHostId: LOCAL_EXECUTION_HOST_ID,
        targetWslDistro: null
      })
    ).toBe(false)
    expect(
      canResumeAiVaultSessionOnTarget({
        sessionFilePath: '/home/user/.claude/s.jsonl',
        sessionExecutionHostId: LOCAL_EXECUTION_HOST_ID,
        targetStatus: 'runtime',
        targetExecutionHostId: remoteHost
      })
    ).toBe(false)

    const matched = resolveAiVaultSessionWorktreeInfo({
      session: {
        id: 'claude:1',
        sessionId: '1',
        agent: 'claude',
        title: 'Local work',
        cwd: '/code/app',
        branch: null,
        model: null,
        filePath: '/home/user/.claude/1.jsonl',
        codexHome: null,
        executionHostId: localProxyHost,
        createdAt: '2026-12-11T00:00:00.000Z',
        updatedAt: '2026-12-11T00:00:00.000Z',
        modifiedAt: '2026-12-11T00:00:00.000Z',
        messageCount: 2,
        totalTokens: 0,
        previewMessages: [],
        queuedMessageCount: 0,
        subagentTranscriptCount: 0,
        resumeCommand: 'claude --resume 1',
        subagent: null
      },
      worktrees: [
        {
          id: 'wt-local',
          path: '/code/app',
          repoId: 'repo-local',
          displayName: 'app',
          hostId: LOCAL_EXECUTION_HOST_ID
        }
      ],
      activeWorktreeId: 'wt-local'
    })
    expect(matched?.worktreeId).toBe('wt-local')
    expect(matched?.status).toBe('current')
  })
})
