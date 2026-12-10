import {
  TEXT_GENERATION_FAILURE_COPY as EN,
  type TextGenerationFailureCode
} from '../../../../src/shared/text-generation/text-generation-failure-copy'
import { translate } from '../../i18n/mobile-i18n'

type CopyValues = Record<string, string | number>

function isTextGenerationFailureCode(code: unknown): code is TextGenerationFailureCode {
  return typeof code === 'string' && Object.hasOwn(EN, code)
}

type TextGenerationFailure = {
  error: string
  errorCode?: unknown
  errorParams?: unknown
  errorDetail?: unknown
}

export function textGenerationErrorText(failure: TextGenerationFailure): string {
  if (!isTextGenerationFailureCode(failure.errorCode)) {
    return failure.error
  }
  const params: Record<string, unknown> =
    typeof failure.errorParams === 'object' && failure.errorParams !== null
      ? { ...failure.errorParams }
      : {}
  const values: CopyValues = {}
  for (const [, slot] of EN[failure.errorCode].matchAll(/\{\{(\w+)\}\}/g)) {
    const value = slot === 'detail' ? failure.errorDetail : params[slot]
    if (typeof value !== 'string' && typeof value !== 'number') {
      return failure.error
    }
    values[slot] = value
  }
  const code = failure.errorCode
  return translate(`sourceControl.textGenerationFailure.${code}`, EN[code], values)
}
