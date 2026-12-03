import { createHmac, randomBytes } from 'node:crypto'
import { mkdtemp } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import {
  GITHUB_READING_TRANSLATION_SETUP_REQUIRED,
  GITHUB_READING_TRANSLATION_TIMEOUT_MS,
  type GitHubReadingTranslationProvider,
  type GitHubReadingTranslationRequest,
  type GitHubReadingTranslationResult
} from '../../../shared/github/reading-translation'
import { isTuiAgentEnabled } from '../../../shared/agent-launch/catalog/tui-agent-selection'
import { waitForPromiseWithSignal } from '../../../shared/concurrency/abort-signal-reason'
import { removeTree } from '../../../shared/file-write/windows-transient-lock-removal'
import type { GlobalSettings } from '../../../shared/settings/global-settings-types'
import { planCommitMessageGeneration } from '../../../shared/source-control/ai/generation/commit-message-plan'
import { LOCAL_COMMIT_MESSAGE_HOST_KEY } from '../../../shared/source-control/ai/generation/commit-message-host-key'
import {
  resolveSourceControlAiForOperation,
  type SourceControlAiSettingsInput
} from '../../../shared/source-control/ai/source-control-ai-operation-resolution'
import { normalizeSourceControlAiSettings } from '../../../shared/source-control/ai/settings/source-control-ai-settings'
import { selectPersistedModelId } from '../../../shared/source-control/ai/settings/source-control-ai-model-selection'
import { getSelectedClaudeAccountIdForTarget } from '../../claude-accounts/selection/runtime-selection'
import {
  prepareClaudeTextGenerationEnvironment,
  type CommitMessageAgentEnvironmentResolvers
} from '../execution/commit-message-agent-environment'
import { spawnSourceControlAgent } from '../execution/source-control-agent-launch'
import { cancelLocalGeneration } from '../execution/source-control-generation-lanes'
import { runLocalPlanForAgent } from '../execution/source-control-local-generation'
import {
  buildGitHubReadingTranslationPrompt,
  GITHUB_READING_TRANSLATION_INSTRUCTIONS,
  parseGitHubReadingTranslations
} from './github-reading-translation-protocol'
import {
  CLAUDE_TRANSLATION_ROUTING_KEYS,
  prepareClaudeTranslationEnv
} from './github-reading-translation-claude-env'

export type GitHubReadingTranslationHost = {
  getSettings: () => SourceControlAiSettingsInput &
    Partial<
      Pick<
        GlobalSettings,
        'activeClaudeManagedAccountId' | 'activeClaudeManagedAccountIdsByRuntime'
      >
    >
  getAgentEnvironment: () => CommitMessageAgentEnvironmentResolvers | undefined
}

const OPERATION = 'github-reading-translation'
const PROVIDER_KEYS_SECRET = randomBytes(32)
const MODEL_ID = /^[a-z0-9][a-z0-9._:/[\]-]{0,199}$/i
const UNSPECIFIED_MODEL = /^(auto|default|opusplan)(\[1m\])?$/i
const CLAUDE_TRANSLATION_SETTINGS = JSON.stringify({
  disableAllHooks: true,
  switchModelsOnFlag: false,
  fallbackModel: []
})

function readProviderSettings(
  host: GitHubReadingTranslationHost
): { model: string; thinkingLevel?: string; accountId: string | null } | undefined {
  try {
    const settings = host.getSettings()
    const source = normalizeSourceControlAiSettings(
      settings.sourceControlAi,
      settings.commitMessageAi
    )
    const configuredAgent = source.actions?.commitMessage?.agentId ?? source.agentId
    if (
      (configuredAgent && configuredAgent !== 'claude') ||
      !isTuiAgentEnabled('claude', settings.disabledTuiAgents)
    ) {
      return undefined
    }
    const resolved = resolveSourceControlAiForOperation({
      operation: 'commitMessage',
      settings: {
        ...settings,
        // Unset text generation preferences use the safe text task default, independent of chat.
        defaultTuiAgent: null,
        sourceControlAi: {
          ...source,
          actions: {
            commitMessage: {
              agentId: configuredAgent,
              commandInputTemplate: '{basePrompt}'
            }
          }
        }
      }
    })
    if (resolved.ok && resolved.value.params.agentId === 'claude') {
      const configuredModel = selectPersistedModelId({
        source,
        legacy: settings.commitMessageAi,
        repoOverrides: null,
        operation: 'commitMessage',
        hostKey: LOCAL_COMMIT_MESSAGE_HOST_KEY,
        agentId: 'claude',
        isAvailable: () => true
      })
      const recipe = resolved.value.params
      const model = configuredModel ?? recipe.model
      if (MODEL_ID.test(model) && !UNSPECIFIED_MODEL.test(model)) {
        return {
          model,
          thinkingLevel: model === recipe.model ? recipe.thinkingLevel : undefined,
          accountId: getSelectedClaudeAccountIdForTarget(settings)
        }
      }
    }
  } catch {
    throw new Error('Could not read the GitHub reading translation provider.')
  }
  return undefined
}

function resolveClaudeModel(model: string, env: NodeJS.ProcessEnv): string {
  const family = /^(haiku|sonnet|opus|fable|best)(\[1m\])?$/i.exec(model)
  const name = family?.[1].toUpperCase()
  const override = name && env[`ANTHROPIC_DEFAULT_${name === 'BEST' ? 'OPUS' : name}_MODEL`]?.trim()
  if (!override) {
    return model
  }
  const resolved = family?.[2] && !override.endsWith('[1m]') ? `${override}[1m]` : override
  if (!MODEL_ID.test(resolved) || UNSPECIFIED_MODEL.test(resolved)) {
    throw new Error(GITHUB_READING_TRANSLATION_SETUP_REQUIRED)
  }
  return resolved
}

function claudeProviderLabel(model: string, env: NodeJS.ProcessEnv): string {
  const label = `Claude · ${model}`
  const endpoint = env.ANTHROPIC_BASE_URL
  if (!endpoint) {
    return label
  }
  const url = URL.parse(endpoint)
  if (!url?.hostname || (url.protocol !== 'http:' && url.protocol !== 'https:')) {
    throw new Error(GITHUB_READING_TRANSLATION_SETUP_REQUIRED)
  }
  return url.origin === 'https://api.anthropic.com' ? label : `${label} via ${url.hostname}`
}

async function resolveProvider(host: GitHubReadingTranslationHost, signal?: AbortSignal) {
  const selection = readProviderSettings(host)
  if (!selection) {
    throw new Error(GITHUB_READING_TRANSLATION_SETUP_REQUIRED)
  }
  const deadline = AbortSignal.timeout(10_000)
  const preparationSignal = signal ? AbortSignal.any([signal, deadline]) : deadline
  const prepared = await (async () => {
    try {
      const environment = prepareClaudeTextGenerationEnvironment(host.getAgentEnvironment()).then(
        prepareClaudeTranslationEnv
      )
      return await waitForPromiseWithSignal(environment, preparationSignal)
    } catch {
      return null
    }
  })()
  throwIfCanceled(signal)
  if (!prepared) {
    throw new Error('Could not prepare the GitHub reading translation provider.')
  }
  if (prepared.kind === 'unsupported') {
    throw new Error(GITHUB_READING_TRANSLATION_SETUP_REQUIRED)
  }
  const current = readProviderSettings(host)
  if (!current || current.model !== selection.model || current.accountId !== selection.accountId) {
    throw new Error('The translation provider changed. Confirm the provider and try again.')
  }
  const { env } = prepared
  if (
    ['BEDROCK', 'VERTEX', 'FOUNDRY'].some((provider) =>
      /^(1|true|yes|on)$/i.test(env[`CLAUDE_CODE_USE_${provider}`]?.trim() ?? '')
    )
  ) {
    throw new Error(GITHUB_READING_TRANSLATION_SETUP_REQUIRED)
  }
  const model = resolveClaudeModel(current.model, env)
  const providerLabel = claudeProviderLabel(model, env)
  const providerKey = createHmac('sha256', PROVIDER_KEYS_SECRET)
    .update(
      JSON.stringify([
        'claude',
        model,
        current.accountId,
        CLAUDE_TRANSLATION_ROUTING_KEYS.map((key) => env[key])
      ])
    )
    .digest('hex')
  return {
    provider: { providerLabel, providerKey },
    env,
    thinkingLevel: current.thinkingLevel,
    model
  }
}

function throwIfCanceled(signal?: AbortSignal): void {
  if (signal?.aborted) {
    throw new DOMException('GitHub reading translation was canceled.', 'AbortError')
  }
}

export async function getGitHubReadingTranslationProvider(
  host: GitHubReadingTranslationHost
): Promise<GitHubReadingTranslationProvider> {
  const { provider } = await resolveProvider(host)
  return provider
}

export async function translateGitHubReadingSegments(
  host: GitHubReadingTranslationHost,
  request: GitHubReadingTranslationRequest,
  signal?: AbortSignal
): Promise<GitHubReadingTranslationResult> {
  throwIfCanceled(signal)
  const prompt = buildGitHubReadingTranslationPrompt(request)
  const { providerKey, segments } = request
  const cwd = await mkdtemp(join(tmpdir(), 'orca-github-translation-')).catch(() => {
    throw new Error('Could not start GitHub reading translation.')
  })
  const cancel = (): void => cancelLocalGeneration(OPERATION, cwd)
  signal?.addEventListener('abort', cancel, { once: true })
  try {
    throwIfCanceled(signal)
    const { provider, model, thinkingLevel, env } = await resolveProvider(host, signal)
    if (provider.providerKey !== providerKey) {
      throw new Error('The translation provider changed. Confirm the provider and try again.')
    }
    // A single strict Claude attempt. Recipe arguments, command overrides, and CLI model retries
    // could weaken tool policy or route the source text to a different model.
    const planned = planCommitMessageGeneration(
      { agentId: 'claude', model, thinkingLevel, toolFree: true },
      prompt
    )
    if (!planned.ok) {
      throw new Error('Could not start GitHub reading translation with the selected model.')
    }
    const args = [...planned.localArgs]
    const settingsIndex = args.indexOf('--settings')
    if (settingsIndex === -1) {
      throw new Error('Could not start GitHub reading translation with the required tool policy.')
    }
    args[settingsIndex + 1] = CLAUDE_TRANSLATION_SETTINGS
    const result = await runLocalPlanForAgent({
      agentId: 'claude',
      plan: {
        ...planned.plan,
        args: [
          ...args,
          '--mcp-config',
          '{"mcpServers":{}}',
          '--setting-sources',
          '',
          '--safe-mode',
          '--disable-slash-commands',
          '--no-chrome',
          '--no-session-persistence',
          '--system-prompt',
          GITHUB_READING_TRANSLATION_INSTRUCTIONS
        ]
      },
      target: { kind: 'local', cwd, env },
      operation: OPERATION,
      timeoutMs: GITHUB_READING_TRANSLATION_TIMEOUT_MS,
      spawnAgent: spawnSourceControlAgent,
      shouldExecute: () => !signal?.aborted
    }).catch(() => null)
    throwIfCanceled(signal)
    if (!result?.success) {
      throw new Error('The translation provider could not complete the request.')
    }
    return { translations: parseGitHubReadingTranslations(result.rawOutput, segments) }
  } finally {
    signal?.removeEventListener('abort', cancel)
    await removeTree(cwd).catch(() => {})
  }
}
