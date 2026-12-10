import { translate } from '@/i18n/i18n'
import {
  EPHEMERAL_VM_FAILURE_COPY as EN,
  type EphemeralVmFailure,
  type EphemeralVmFailureCode
} from '../../../../shared/remote-runtime/ephemeral-vm-recipes/ephemeral-vm-failure-copy'
import type { EphemeralVmRuntimeRecord } from '../../../../shared/remote-runtime/ephemeral-vm-store/ephemeral-vm-runtimes'

type Params = Record<string, string | number>

function text(params: Params | undefined, name: string): string | null {
  const value = params?.[name]
  return typeof value === 'string' ? value : null
}

function num(params: Params | undefined, name: string): number | null {
  const value = params?.[name]
  return typeof value === 'number' ? value : null
}

function isEphemeralVmFailureCode(code: string): code is EphemeralVmFailureCode {
  return Object.hasOwn(EN, code)
}

type Copy = Record<EphemeralVmFailureCode, (params: Params | undefined) => string | null>

function isCopy(copy: Record<string, Copy[EphemeralVmFailureCode]>): copy is Copy {
  return Object.keys(EN).every((code) => typeof copy[code] === 'function')
}

// null = required param missing; caller shows the host's English `error`.
const copy = Object.fromEntries(
  Object.keys(EN)
    .filter(isEphemeralVmFailureCode)
    .map((code) => [
      code,
      (params: Params | undefined) => {
        const fallback = EN[code]
        const names = [...fallback.matchAll(/\{\{(\w+)\}\}/g)].map((match) => match[1])
        if (names.length === 0) {
          return translate(`ephemeralVm.errors.${code}`, fallback)
        }
        const values: Params = {}
        for (const name of names) {
          const value = name === 'exitCode' ? num(params, name) : text(params, name)
          if (value === null) {
            return null
          }
          values[name] = value
        }
        return translate(`ephemeralVm.errors.${code}`, fallback, values)
      }
    ])
)

if (!isCopy(copy)) {
  throw new Error('Ephemeral VM error copy is incomplete.')
}

const COPY: Copy = copy

/** Localized text for a coded failure; uncoded, unknown, or incomplete codes show the host's English. */
export function ephemeralVmErrorText(failure: EphemeralVmFailure): string {
  const code = failure.errorCode
  if (!code || !isEphemeralVmFailureCode(code)) {
    return failure.error
  }
  return COPY[code](failure.errorParams) ?? failure.error
}

export function ephemeralVmCleanupErrorText(
  runtime: Pick<
    EphemeralVmRuntimeRecord,
    'cleanupLastError' | 'cleanupLastErrorCode' | 'cleanupLastErrorParams'
  >
): string | null {
  if (!runtime.cleanupLastError) {
    return null
  }
  return ephemeralVmErrorText({
    error: runtime.cleanupLastError,
    errorCode: runtime.cleanupLastErrorCode,
    errorParams: runtime.cleanupLastErrorParams
  })
}
