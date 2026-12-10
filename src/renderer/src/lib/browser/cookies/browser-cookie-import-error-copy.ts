import { translate } from '@/i18n/i18n'
import {
  BROWSER_COOKIE_IMPORT_FAILURE_COPY as EN,
  type BrowserCookieImportFailure,
  type BrowserCookieImportFailureCode
} from '../../../../../shared/browser/cookies/browser-cookie-import-failure-copy'

type Values = {
  text: (name: string) => string | null
  count: (name: string) => number | null
}

function isBrowserCookieImportFailureCode(code: unknown): code is BrowserCookieImportFailureCode {
  return typeof code === 'string' && Object.hasOwn(EN, code)
}

type Copy = Record<BrowserCookieImportFailureCode, (values: Values) => string | null>

function isCopy(copy: Record<string, Copy[BrowserCookieImportFailureCode]>): copy is Copy {
  return Object.keys(EN).every((code) => typeof copy[code] === 'function')
}

// null = required values missing; caller shows the host's English `reason`.
const copy = Object.fromEntries(
  Object.keys(EN)
    .filter(isBrowserCookieImportFailureCode)
    .map((code) => [
      code,
      (values: Values) => {
        if (code === 'fileNoValidCookies') {
          const count = values.count('count')
          return count === null
            ? null
            : translate(`browser.cookieImport.errors.${code}`, EN[code].other, {
                count,
                defaultValue_one: EN[code].one
              })
        }
        const fallback = EN[code]
        const names = [...fallback.matchAll(/\{\{(\w+)\}\}/g)].map((match) => match[1])
        if (names.length === 0) {
          return translate(`browser.cookieImport.errors.${code}`, fallback)
        }
        const params: Record<string, string> = {}
        for (const name of names) {
          const value = values.text(name)
          if (value === null) {
            return null
          }
          params[name] = value
        }
        return translate(`browser.cookieImport.errors.${code}`, fallback, params)
      }
    ])
)

if (!isCopy(copy)) {
  throw new Error('Browser cookie import error copy is incomplete.')
}

const COPY: Copy = copy

/** Unknown codes (newer host) and uncoded failures (older host) show the host's English reason. */
export function browserCookieImportFailureText(
  failure: Pick<
    BrowserCookieImportFailure,
    'reason' | 'reasonCode' | 'reasonParams' | 'reasonDetail'
  >
): string {
  if (!isBrowserCookieImportFailureCode(failure.reasonCode)) {
    return failure.reason
  }
  const params = failure.reasonParams ?? {}
  const read = (name: string): unknown => (Object.hasOwn(params, name) ? params[name] : undefined)
  const values: Values = {
    text: (name) => {
      const value = name === 'detail' ? failure.reasonDetail : read(name)
      return typeof value === 'string' ? value : null
    },
    count: (name) => {
      const value = read(name)
      return typeof value === 'number' && Number.isFinite(value) ? value : null
    }
  }
  return COPY[failure.reasonCode](values) ?? failure.reason
}
