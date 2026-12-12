import { structuredChatWorkspaceHost } from '@/lib/workspace/ownership/structured-chat-workspace-host'
import { useAppStore } from '@/store/index'
import { activateAndRevealWorkspace } from '@/lib/workspace/activation/worktree-activation'
import { launchAgentInNewTabWithOutcome } from '@/lib/agent-session/launch/new-tab/launch-agent-in-new-tab'
import {
  openDesktopStructuredSession,
  structuredSessionOpenFeedback
} from '@/lib/agent-session/open/activate-ai-vault-structured-session'
import { buildAiVaultResumeStartupForWorktree } from '@/lib/agent-session/resume/history/ai-vault-resume-command'
import { launchAiVaultSessionInNewTab } from '@/lib/agent-session/resume/history/launch-ai-vault-session'
import { openNativeChatSubagent } from '@/components/native-chat/subagents/native-chat-open-subagent'
import { structuredAgentSessionTargetForHost } from '@/runtime/native-chat/session-ownership/structured-agent-session-owner'
import { isTuiAgent } from '../../../../../shared/agent-launch/catalog/tui-agent-config'
import { createNonSecureContextUuid } from '../../../../../shared/identifiers/non-secure-context-uuid'
import {
  getRetainedProjectSession,
  removeRetainedProjectSession
} from './retained-project-sessions-registry'

/** Reopen or resume a retained closed session when the user selects it from the sidebar. */
export async function reopenRetainedProjectSession(
  paneKey: string,
  options?: { subagentId?: string }
): Promise<boolean> {
  const record = getRetainedProjectSession(paneKey)
  if (!record) {
    return false
  }
  const { resume } = record
  const workspaceHostId =
    resume.kind === 'structured-chat'
      ? structuredChatWorkspaceHost(
          useAppStore.getState().repos,
          resume.worktreeId,
          resume.executionHostId
        )
      : resume.executionHostId
  if (
    activateAndRevealWorkspace(resume.worktreeId, {
      executionHostId: workspaceHostId,
      revealInSidebar: false,
      clearSidebarFilters: false
    }) === false
  ) {
    return false
  }

  if (resume.kind === 'structured-chat') {
    const target = structuredAgentSessionTargetForHost(resume.executionHostId) ?? undefined
    const allowFreshFallback = Boolean(
      record.thread.isUnreportedSession && isTuiAgent(resume.agent)
    )
    const result = await openDesktopStructuredSession(
      {
        kind: 'history',
        structuredSession: { workspaceId: resume.worktreeId, sessionId: resume.sessionId },
        agent: resume.agent
      },
      {
        target,
        ...(allowFreshFallback
          ? { feedback: { ...structuredSessionOpenFeedback, gone: () => undefined } }
          : {})
      }
    )
    if (result.kind === 'opened') {
      removeRetainedProjectSession(paneKey)
      if (options?.subagentId) {
        openNativeChatSubagent(paneKey, options.subagentId)
      }
      return true
    }
    if (result.kind === 'failed' && result.failure.reason === 'gone') {
      if (record.thread.isUnreportedSession && isTuiAgent(resume.agent)) {
        launchAgentInNewTabWithOutcome({
          requestId: createNonSecureContextUuid(),
          agent: resume.agent,
          worktreeId: resume.worktreeId,
          workspaceExecutionHostId: workspaceHostId,
          launchSource: 'sidebar',
          activate: true
        })
        removeRetainedProjectSession(paneKey)
        return true
      }
      removeRetainedProjectSession(paneKey)
    }
    return false
  }

  if (resume.kind === 'cli-terminal') {
    const state = useAppStore.getState()
    const startup = buildAiVaultResumeStartupForWorktree({
      state,
      worktreeId: resume.worktreeId,
      session: {
        agent: resume.agent,
        sessionId: resume.providerSession.id,
        cwd: resume.cwd ?? null,
        codexHome: null,
        executionHostId: resume.executionHostId,
        ...(resume.providerSession.transcriptPath
          ? { filePath: resume.providerSession.transcriptPath }
          : {})
      },
      commandOverride: state.settings?.agentCmdOverrides?.[resume.agent]
    })
    const launched = launchAiVaultSessionInNewTab({
      agent: resume.agent,
      worktreeId: resume.worktreeId,
      command: startup.command,
      cwd: startup.cwd,
      env: startup.env,
      envToDelete: startup.envToDelete,
      launchConfig: startup.launchConfig,
      providerSession: startup.providerSession ?? resume.providerSession
    })
    if (launched.tabId !== null) {
      removeRetainedProjectSession(paneKey)
      return true
    }
    const outcome = await launched.runtimeLaunch
    if (outcome.status === 'created') {
      removeRetainedProjectSession(paneKey)
      return true
    }
    return false
  }

  if (isTuiAgent(resume.agent)) {
    const launched = launchAgentInNewTabWithOutcome({
      requestId: createNonSecureContextUuid(),
      agent: resume.agent,
      worktreeId: resume.worktreeId,
      workspaceExecutionHostId: resume.executionHostId,
      ...(resume.cwd ? { initialCwd: resume.cwd } : {}),
      launchSource: 'sidebar',
      activate: true
    })
    if (launched && 'refused' in launched) {
      return false
    }
  } else {
    useAppStore.getState().createTab(resume.worktreeId)
  }
  removeRetainedProjectSession(paneKey)
  return true
}
