import { translate } from '@/i18n/i18n'
import {
  CODE_HOST_FAILURE_COPY as EN,
  type CodeHostFailureCode
} from '../../../../../shared/source-control/code-host-failure-copy'
import {
  REVIEW_START_POINT_FAILURE_COPY as START_EN,
  type ReviewStartPointFailureCode
} from '../../../../../shared/worktree/hosted-review/review-start-point-failure-copy'

function isCodeHostFailureCode(code: unknown): code is CodeHostFailureCode {
  return typeof code === 'string' && Object.hasOwn(EN, code)
}

type Copy = Record<CodeHostFailureCode, (detail: string | null) => string | null>

function isCopy(copy: Record<string, Copy[CodeHostFailureCode]>): copy is Copy {
  return Object.keys(EN).every((code) => typeof copy[code] === 'function')
}

// null = required detail missing; caller shows the host's English `error`.
const copy = Object.fromEntries(
  Object.keys(EN)
    .filter(isCodeHostFailureCode)
    .map((code) => [
      code,
      (detail: string | null) => {
        const fallback = EN[code]
        if (!fallback.includes('{{detail}}')) {
          return translate(`codeHost.errors.${code}`, fallback)
        }
        return detail === null ? null : translate(`codeHost.errors.${code}`, fallback, { detail })
      }
    ])
)

if (!isCopy(copy)) {
  throw new Error('Code host error copy is incomplete.')
}

const COPY: Copy = copy

type CodeHostFailureLike = { errorCode?: unknown; errorDetail?: unknown }

/** GitHub/GitLab operation failure text; uncoded (older host) or unknown (newer host) results show the English `error`. */
export function codeHostErrorText(failure: CodeHostFailureLike & { error: string }): string
export function codeHostErrorText(
  failure: CodeHostFailureLike & { error?: string }
): string | undefined
export function codeHostErrorText(
  failure: CodeHostFailureLike & { error?: string }
): string | undefined {
  if (!isCodeHostFailureCode(failure.errorCode)) {
    return failure.error
  }
  const detail = typeof failure.errorDetail === 'string' ? failure.errorDetail : null
  return COPY[failure.errorCode](detail) ?? failure.error
}

type StartPointValues = { number: number | null; ref: string | null; detail: string | null }

// null = required values missing; caller shows the host's English `error`.
type StartPointCopy = Record<
  ReviewStartPointFailureCode,
  (values: StartPointValues) => string | null
>

function isReviewStartPointFailureCode(code: unknown): code is ReviewStartPointFailureCode {
  return typeof code === 'string' && Object.hasOwn(START_EN, code)
}

function isStartPointCopy(
  copy: Record<string, StartPointCopy[ReviewStartPointFailureCode]>
): copy is StartPointCopy {
  return Object.keys(START_EN).every((code) => typeof copy[code] === 'function')
}

const startPointCopy = Object.fromEntries(
  Object.keys(START_EN)
    .filter(isReviewStartPointFailureCode)
    .map((code) => [
      code,
      (values: StartPointValues) => {
        const fallback = START_EN[code]
        if (fallback.includes('{{number}}')) {
          return values.number === null
            ? null
            : translate(`codeHost.startPoint.${code}`, fallback, { number: values.number })
        }
        if (fallback.includes('{{ref}}')) {
          if (values.ref === null) {
            return null
          }
          if (fallback.includes('{{detail}}')) {
            return values.detail === null
              ? null
              : translate(`codeHost.startPoint.${code}`, fallback, {
                  ref: values.ref,
                  detail: values.detail
                })
          }
          return translate(`codeHost.startPoint.${code}`, fallback, { ref: values.ref })
        }
        return translate(`codeHost.startPoint.${code}`, fallback)
      }
    ])
)

if (!isStartPointCopy(startPointCopy)) {
  throw new Error('Review start-point error copy is incomplete.')
}

const START_POINT_COPY: StartPointCopy = startPointCopy

/** PR/MR start-point failure text; uncoded, unknown, or incomplete results show the English `error`. */
export function reviewStartPointErrorText(failure: {
  error: string
  errorCode?: unknown
  errorParams?: unknown
  errorDetail?: unknown
}): string {
  if (!isReviewStartPointFailureCode(failure.errorCode)) {
    return failure.error
  }
  const params =
    typeof failure.errorParams === 'object' && failure.errorParams !== null
      ? failure.errorParams
      : {}
  const number = 'number' in params && typeof params.number === 'number' ? params.number : null
  const ref = 'ref' in params && typeof params.ref === 'string' ? params.ref : null
  const detail = typeof failure.errorDetail === 'string' ? failure.errorDetail : null
  return START_POINT_COPY[failure.errorCode]({ number, ref, detail }) ?? failure.error
}
