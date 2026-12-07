import type { PreloadApi } from '../../../../../shared/desktop-api/api-types'
import { translate } from '@/i18n/i18n'
import {
  pickCommitMessageGenerationSettings,
  type CommitMessageGenerationSettings
} from '../../../../../shared/source-control/ai/generation/commit-message-generation-settings'
import { TEXT_GENERATION_CLIENT_TIMEOUT_MS } from '../../../../../shared/text-generation/text-generation-client-timeout'
import { toRuntimeWorktreeSelector } from '../../../runtime/rpc/targets/runtime-worktree-selector'
import { callRuntimeResult } from '../../runtime/client/web-runtime-calls'
import { requireActiveEnvironmentOrNull } from '../../runtime/client/web-runtime-session'
import { SETTINGS_STORAGE_KEY, readJson } from '../web-storage'
import {
  listAllRuntimeDetectedWorktrees,
  resolveRuntimeWorktreeByPath
} from '../workspaces/web-runtime-worktree-catalog'

const CANCEL_TIMEOUT_MS = 5_000

function readCommitMessageGenerationSettings(): CommitMessageGenerationSettings {
  return pickCommitMessageGenerationSettings(
    readJson<CommitMessageGenerationSettings>(SETTINGS_STORAGE_KEY, {})
  )
}

async function resolveGenerationWorktreeSelector(worktreePath?: string): Promise<string> {
  if (worktreePath) {
    const worktree = await resolveRuntimeWorktreeByPath(worktreePath)
    return toRuntimeWorktreeSelector(worktree.id)
  }
  const worktrees = await listAllRuntimeDetectedWorktrees()
  const first = worktrees[0]
  if (!first) {
    throw new Error('No active worktree is available for model discovery.')
  }
  return toRuntimeWorktreeSelector(first.id)
}

export function createWebGitGenerationApi(): Pick<
  PreloadApi['git'],
  | 'generateCommitMessage'
  | 'discoverCommitMessageModels'
  | 'cancelGenerateCommitMessage'
  | 'generatePullRequestFields'
  | 'cancelGeneratePullRequestFields'
> {
  return {
    generateCommitMessage: async (args) => {
      const worktree = await resolveRuntimeWorktreeByPath(args.worktreePath)
      const settings = readCommitMessageGenerationSettings()
      return callRuntimeResult(
        'git.generateCommitMessage',
        {
          worktree: toRuntimeWorktreeSelector(worktree.id),
          ...pickCommitMessageGenerationSettings(settings),
          ...(args.sourceControlAiResolvedParams
            ? { sourceControlAiResolvedParams: args.sourceControlAiResolvedParams }
            : {}),
          ...(args.sourceControlAi ? { sourceControlAi: args.sourceControlAi } : {}),
          ...(args.agentCmdOverrides ? { agentCmdOverrides: args.agentCmdOverrides } : {})
        },
        TEXT_GENERATION_CLIENT_TIMEOUT_MS
      )
    },
    discoverCommitMessageModels: async ({ agentId, worktreePath }) => {
      if (!requireActiveEnvironmentOrNull()) {
        return {
          success: false,
          error: translate(
            'web.git.discoveryUnavailableOffline',
            'Commit message model discovery is unavailable offline.'
          )
        }
      }
      try {
        const worktree = await resolveGenerationWorktreeSelector(worktreePath)
        const settings = readCommitMessageGenerationSettings()
        return await callRuntimeResult(
          'git.discoverCommitMessageModels',
          {
            worktree,
            agentId,
            ...(settings.agentCmdOverrides ? { agentCmdOverrides: settings.agentCmdOverrides } : {})
          },
          TEXT_GENERATION_CLIENT_TIMEOUT_MS
        )
      } catch (error) {
        return {
          success: false,
          error: error instanceof Error ? error.message : String(error)
        }
      }
    },
    cancelGenerateCommitMessage: async ({ worktreePath }) => {
      if (!requireActiveEnvironmentOrNull()) {
        return
      }
      const worktree = await resolveRuntimeWorktreeByPath(worktreePath).catch(() => null)
      if (!worktree) {
        return
      }
      await callRuntimeResult(
        'git.cancelGenerateCommitMessage',
        { worktree: toRuntimeWorktreeSelector(worktree.id) },
        CANCEL_TIMEOUT_MS
      )
    },
    generatePullRequestFields: async (args) => {
      const worktree = await resolveRuntimeWorktreeByPath(args.worktreePath)
      const settings = readCommitMessageGenerationSettings()
      return callRuntimeResult(
        'git.generatePullRequestFields',
        {
          worktree: toRuntimeWorktreeSelector(worktree.id),
          base: args.base,
          title: args.title,
          body: args.body,
          draft: args.draft,
          ...(args.provider !== undefined ? { provider: args.provider } : {}),
          ...(args.useTemplate !== undefined ? { useTemplate: args.useTemplate } : {}),
          ...pickCommitMessageGenerationSettings(settings),
          ...(args.sourceControlAiResolvedParams
            ? { sourceControlAiResolvedParams: args.sourceControlAiResolvedParams }
            : {}),
          ...(args.sourceControlAi ? { sourceControlAi: args.sourceControlAi } : {}),
          ...(args.agentCmdOverrides ? { agentCmdOverrides: args.agentCmdOverrides } : {})
        },
        TEXT_GENERATION_CLIENT_TIMEOUT_MS
      )
    },
    cancelGeneratePullRequestFields: async ({ worktreePath }) => {
      if (!requireActiveEnvironmentOrNull()) {
        return
      }
      const worktree = await resolveRuntimeWorktreeByPath(worktreePath).catch(() => null)
      if (!worktree) {
        return
      }
      await callRuntimeResult(
        'git.cancelGeneratePullRequestFields',
        { worktree: toRuntimeWorktreeSelector(worktree.id) },
        CANCEL_TIMEOUT_MS
      )
    }
  }
}
