import { translate } from '@/i18n/i18n'
import type { Translate } from '@/i18n/use-translate'
import {
  TASK_PROVIDER_FAILURE_COPY as EN,
  type TaskProviderErrorCode
} from '../../../../shared/work-items/task-provider-failure'
import { displayIpcErrorMessage } from '../../runtime/errors/ipc-error'

function isTaskProviderErrorCode(code: unknown): code is TaskProviderErrorCode {
  return typeof code === 'string' && Object.hasOwn(EN, code)
}

type Copy = Record<TaskProviderErrorCode, () => string>

function isCopy(copy: Record<string, () => string>): copy is Copy {
  return Object.keys(EN).every((code) => typeof copy[code] === 'function')
}

const copy = Object.fromEntries(
  Object.keys(EN)
    .filter(isTaskProviderErrorCode)
    .map((code) => [
      code,
      () => {
        if (code === 'linear.issuesLoadFailed') {
          return translate('taskProviders.linear.issuesLoadFailed', EN[code])
        }
        return translate(`taskProviders.errors.${code}`, EN[code])
      }
    ])
)

if (!isCopy(copy)) {
  throw new Error('Task provider error copy is incomplete.')
}

const COPY: Copy = copy
const LEGACY_CODES: Record<string, TaskProviderErrorCode> = Object.fromEntries(
  Object.keys(EN)
    .filter(isTaskProviderErrorCode)
    .map((code) => [EN[code], code])
)

export function taskProviderErrorText(error: unknown, errorCode?: unknown, t?: Translate): string {
  const raw = typeof error === 'string' ? error : ''
  const message = displayIpcErrorMessage(raw, t) ?? raw
  const code = isTaskProviderErrorCode(errorCode)
    ? errorCode
    : Object.hasOwn(LEGACY_CODES, message)
      ? LEGACY_CODES[message]
      : undefined
  return code === undefined ? raw : COPY[code]()
}

export function taskProviderErrorMessage(result: { error?: unknown; errorCode?: unknown }): string {
  return taskProviderErrorText(result.error, result.errorCode)
}
