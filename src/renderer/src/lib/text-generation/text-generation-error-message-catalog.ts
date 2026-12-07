import { translate } from '@/i18n/i18n'
import {
  TEXT_GENERATION_FAILURE_COPY,
  type TextGenerationFailureCode
} from '../../../../shared/text-generation/text-generation-failure-copy'

export type TextGenerationCopyValues = Record<string, string | number>
type ErrorCopy = Record<TextGenerationFailureCode, (values: TextGenerationCopyValues) => string>

function isFailureCode(code: string): code is TextGenerationFailureCode {
  return Object.hasOwn(TEXT_GENERATION_FAILURE_COPY, code)
}

function isErrorCopy(
  copy: Record<string, ErrorCopy[TextGenerationFailureCode]>
): copy is ErrorCopy {
  return Object.keys(TEXT_GENERATION_FAILURE_COPY).every((code) => typeof copy[code] === 'function')
}

const copy = Object.fromEntries(
  Object.keys(TEXT_GENERATION_FAILURE_COPY)
    .filter(isFailureCode)
    .map((code) => [
      code,
      (values: TextGenerationCopyValues) =>
        translate(
          `sourceControl.textGeneration.errors.${code}`,
          TEXT_GENERATION_FAILURE_COPY[code],
          values
        )
    ])
)

if (!isErrorCopy(copy)) {
  throw new Error('Text generation error copy is incomplete.')
}

export const TEXT_GENERATION_ERROR_COPY: ErrorCopy = copy
