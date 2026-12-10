import { translate } from '@/i18n/i18n'
import {
  REMOTE_SERVER_PAIRING_FAILURE_COPY as EN,
  type RemoteServerPairingFailureCode
} from '../../../../shared/remote-runtime/pairing/remote-server-pairing-failure-copy'

function isRemoteServerPairingFailureCode(code: unknown): code is RemoteServerPairingFailureCode {
  return typeof code === 'string' && Object.hasOwn(EN, code)
}

type Copy = Record<RemoteServerPairingFailureCode, (name: string | null) => string | null>

function isCopy(copy: Record<string, Copy[RemoteServerPairingFailureCode]>): copy is Copy {
  return Object.keys(EN).every((code) => typeof copy[code] === 'function')
}

// null = required server name missing; caller shows the host's English `message`.
const copy = Object.fromEntries(
  Object.keys(EN)
    .filter(isRemoteServerPairingFailureCode)
    .map((code) => [
      code,
      (name: string | null) => {
        const fallback = EN[code]
        if (!fallback.includes('{{name}}')) {
          return translate(`runtime.remoteServerPairingErrors.${code}`, fallback)
        }
        return name === null
          ? null
          : translate(`runtime.remoteServerPairingErrors.${code}`, fallback, { name })
      }
    ])
)

if (!isCopy(copy)) {
  throw new Error('Remote server pairing error copy is incomplete.')
}

const COPY: Copy = copy

/** A pairing save failure in the UI language; uncoded (older host) or unknown codes show the English `message`. */
export function remoteServerPairingFailureMessage(failure: {
  message: string
  errorCode?: unknown
  errorParams?: unknown
}): string {
  if (!isRemoteServerPairingFailureCode(failure.errorCode)) {
    return failure.message
  }
  const params =
    typeof failure.errorParams === 'object' && failure.errorParams !== null
      ? failure.errorParams
      : {}
  const name = 'name' in params && typeof params.name === 'string' ? params.name : null
  return COPY[failure.errorCode](name) ?? failure.message
}
