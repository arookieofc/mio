import { translate } from '@/i18n/i18n'
import { isWebClientLocation } from '@/app-shell/platform/web-client-location'
import { requireActiveEnvironment } from '@/web/runtime/client/web-runtime-session'
import { isTauriNativeHost } from '@/web/tauri-native-host'
import { getTauriRuntimeEnvironmentId } from '@/web/tauri-runtime-startup'
import {
  throwIfSignalAborted,
  waitForPromiseWithSignal
} from '../../../../shared/concurrency/abort-signal-reason'
import {
  GITHUB_READING_TRANSLATION_SETUP_REQUIRED as setupRequired,
  GITHUB_READING_TRANSLATION_TIMEOUT_MS,
  type GitHubReadingTranslationProvider,
  type GitHubReadingTranslationRequest,
  type GitHubReadingTranslationResult
} from '../../../../shared/github/reading-translation'
import type { RuntimeClientTarget } from '../../../../shared/remote-runtime/host-catalog/runtime-client-target'
import type { TaskSourceContext } from '../../../../shared/work-items/task-source-context'
import { GITHUB_READING_TRANSLATION_RUNTIME_CAPABILITY } from '../../../../shared/work-items/task-source-runtime-capabilities'
import { callRuntimeRpc } from '../rpc/calls/runtime-rpc-call'
import { RuntimeRpcCallError } from '../rpc/calls/runtime-rpc-result'
import { forgeCredentialTarget } from '../source-control/forge/forge-credential-target'

class ReadingTranslationHostUpdateRequiredError extends Error {
  constructor() {
    super(
      translate(
        'auto.runtime.githubReadingTranslation.hostUpdateRequired',
        'Update the Orca host for this GitHub source to use reading translation.'
      )
    )
  }
}

function readingTranslationTarget(
  sourceContext: TaskSourceContext | null | undefined,
  ownerTarget?: RuntimeClientTarget
): RuntimeClientTarget {
  const target = ownerTarget ?? forgeCredentialTarget({ sourceContext })
  if (target.kind === 'environment') {
    return target
  }
  if (isTauriNativeHost()) {
    const environmentId = getTauriRuntimeEnvironmentId()
    if (!environmentId) {
      throw new Error('runtime_unavailable')
    }
    return { kind: 'environment', environmentId }
  }
  if (isWebClientLocation()) {
    return { kind: 'environment', environmentId: requireActiveEnvironment().id }
  }
  return target
}

function callReadingTranslation<TResult>(
  sourceContext: TaskSourceContext | null | undefined,
  method: 'github.getReadingTranslationProvider' | 'github.translateReadingSegments',
  params: GitHubReadingTranslationRequest | undefined,
  timeoutMs: number,
  signal?: AbortSignal,
  ownerTarget?: RuntimeClientTarget
): Promise<TResult> {
  throwIfSignalAborted(signal)
  const target = readingTranslationTarget(sourceContext, ownerTarget)
  const call = callRuntimeRpc<TResult>(target, method, params, {
    timeoutMs,
    signal,
    ...(target.kind === 'environment'
      ? {
          paramsForStatus: (status) => {
            if (!status?.capabilities?.includes(GITHUB_READING_TRANSLATION_RUNTIME_CAPABILITY)) {
              throw new ReadingTranslationHostUpdateRequiredError()
            }
            return params
          }
        }
      : {})
  })
  return waitForPromiseWithSignal(call, signal)
}

export async function getReadingTranslationProvider(
  sourceContext: TaskSourceContext | null | undefined,
  ownerTarget?: RuntimeClientTarget
): Promise<GitHubReadingTranslationProvider> {
  try {
    return await callReadingTranslation(
      sourceContext,
      'github.getReadingTranslationProvider',
      undefined,
      15_000,
      undefined,
      ownerTarget
    )
  } catch (error) {
    if (error instanceof ReadingTranslationHostUpdateRequiredError) {
      throw error
    }
    if (
      error instanceof RuntimeRpcCallError &&
      (error.code === setupRequired || error.message === setupRequired)
    ) {
      throw new Error(
        translate(
          'githubReading.modelSetup',
          'For reading translation, choose a Claude model for commit messages in Settings > Git & Source Control.'
        )
      )
    }
    throw new Error(
      translate('githubReading.providerError', 'Could not load the translation model.')
    )
  }
}

export async function translateReadingSegments(
  sourceContext: TaskSourceContext | null | undefined,
  args: GitHubReadingTranslationRequest,
  signal?: AbortSignal,
  ownerTarget?: RuntimeClientTarget
): Promise<GitHubReadingTranslationResult> {
  return callReadingTranslation(
    sourceContext,
    'github.translateReadingSegments',
    args,
    GITHUB_READING_TRANSLATION_TIMEOUT_MS + 20_000,
    signal,
    ownerTarget
  )
}
