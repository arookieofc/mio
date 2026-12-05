import { translate } from '@/i18n/i18n'
import {
  EMULATOR_FAILURE_COPY as EN,
  matchEmulatorErrorCopy,
  type EmulatorFailureCode
} from '../../../../../shared/emulator/emulator-failure-copy'

type Param = string | null

function isEmulatorFailureCode(code: unknown): code is EmulatorFailureCode {
  return typeof code === 'string' && Object.hasOwn(EN, code)
}

type Copy = Record<EmulatorFailureCode, (params: (name: string) => Param) => string | null>

function isCopy(copy: Record<string, Copy[EmulatorFailureCode]>): copy is Copy {
  return Object.keys(EN).every((code) => typeof copy[code] === 'function')
}

// null = required params missing; caller shows the host's English message.
const copy = Object.fromEntries(
  Object.keys(EN)
    .filter(isEmulatorFailureCode)
    .map((code) => [
      code,
      (param: (name: string) => Param) => {
        const fallback = EN[code]
        const names = [...fallback.matchAll(/\{\{(\w+)\}\}/g)].map((match) => match[1])
        if (names.length === 0) {
          return translate(`emulator.errors.${code}`, fallback)
        }
        const values: Record<string, string> = {}
        for (const name of names) {
          const value = param(name)
          if (value === null) {
            return null
          }
          values[name] = value
        }
        return translate(`emulator.errors.${code}`, fallback, values)
      }
    ])
)

if (!isCopy(copy)) {
  throw new Error('Emulator error copy is incomplete.')
}

const COPY: Copy = copy

function codedText(code: unknown, params: unknown): string | null {
  if (!isEmulatorFailureCode(code)) {
    return null
  }
  const values: Record<string, string> =
    typeof params === 'object' && params !== null
      ? Object.fromEntries(
          Object.entries(params).filter(
            (entry): entry is [string, string] => typeof entry[1] === 'string'
          )
        )
      : {}
  return COPY[code]((name) => (Object.hasOwn(values, name) ? values[name] : null))
}

/** Availability text: known codes translate; unknown codes and older hosts keep the English message. */
export function emulatorMessageText(source: {
  message?: string
  messageCode?: unknown
  messageParams?: unknown
}): string {
  return codedText(source.messageCode, source.messageParams) ?? source.message ?? ''
}

/** Thrown EmulatorError text: carries only its operational code and English message over RPC. */
export function emulatorErrorText(error: unknown, fallback: string): string {
  if (!(error instanceof Error) || !error.message) {
    return fallback
  }
  const copy = matchEmulatorErrorCopy('code' in error ? error.code : undefined, error.message)
  return (copy && codedText(copy.code, copy.params)) ?? error.message
}
