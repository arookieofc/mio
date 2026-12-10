import { translate } from '@/i18n/i18n'
import type { Translate } from '@/i18n/use-translate'
import type { LinuxPackageCommandUnavailableReason } from '../../../../shared/updater/update-status-types'
import { isReleaseChannel, type ReleaseChannel } from '../../../../shared/updater/release-channel'
import {
  UPDATER_FAILURE_COPY as EN,
  type UpdaterFailureCode
} from '../../../../shared/updater/updater-failure-copy'

const CHANNEL_LABELS: Record<ReleaseChannel, (t: Translate) => string> = {
  stable: (t) => t('auto.components.settings.ReleaseChannelSection.stableLabel', 'Stable'),
  rc: (t) => t('auto.components.settings.ReleaseChannelSection.rcLabel', 'RC'),
  hourly: (t) => t('auto.components.settings.ReleaseChannelSection.hourlyLabel', 'Hourly'),
  daily: (t) => t('auto.components.settings.ReleaseChannelSection.dailyLabel', 'Daily'),
  adhoc: (t) => t('auto.components.settings.ReleaseChannelSection.adhocLabel', 'Ad hoc')
}

export function getReleaseChannelLabel(channel: string, t: Translate = translate): string {
  // Updater errors can carry an ID or its legacy English label.
  const id = channel.toLowerCase()
  return isReleaseChannel(id) ? CHANNEL_LABELS[id](t) : channel
}

type Param = (name: string) => string | null
type CountParam = (name: string) => number | null

const COMMAND_UNAVAILABLE_CODES: Record<LinuxPackageCommandUnavailableReason, UpdaterFailureCode> =
  {
    'no-sudo': 'linuxPackageNoSudo',
    'no-package-manager': 'linuxPackageNoPackageManager'
  }

function isUpdaterFailureCode(code: unknown): code is UpdaterFailureCode {
  return typeof code === 'string' && Object.hasOwn(EN, code)
}

type Copy = Record<UpdaterFailureCode, (param: Param, count: CountParam) => string | null>

function isCopy(copy: Record<string, Copy[UpdaterFailureCode]>): copy is Copy {
  return Object.keys(EN).every((code) => typeof copy[code] === 'function')
}

const PLURAL_ONE = {
  rateLimitedInMinutes: 'GitHub rate limit reached. Try again in about {{count}} minute.',
  rateLimitedInMinutesSignedOut:
    "GitHub rate limit reached. Try again in about {{count}} minute, or run `gh auth login` so Mio can use your account's higher limit."
}

// null = required params missing; caller shows the host's English message.
const copy = Object.fromEntries(
  Object.keys(EN)
    .filter(isUpdaterFailureCode)
    .map((code) => [
      code,
      (param: Param, count: CountParam) => {
        const fallback = EN[code]
        if (code === 'rateLimitedInMinutes' || code === 'rateLimitedInMinutesSignedOut') {
          const minutes = count('count')
          return minutes === null
            ? null
            : translate(`updates.failure.${code}`, fallback, {
                count: minutes,
                defaultValue_one: PLURAL_ONE[code]
              })
        }
        const names = [...fallback.matchAll(/\{\{(\w+)\}\}/g)].map((match) => match[1])
        if (names.length === 0) {
          return translate(`updates.failure.${code}`, fallback)
        }
        const values: Record<string, string | number> = {}
        for (const name of names) {
          if (name === 'status') {
            const status = count(name)
            if (status === null) {
              return null
            }
            values[name] = status
            continue
          }
          const value = param(name)
          if (value === null) {
            return null
          }
          values[name] =
            name === 'channel' && code !== 'unknownReleaseChannel'
              ? getReleaseChannelLabel(value)
              : value
        }
        return translate(`updates.failure.${code}`, fallback, values)
      }
    ])
)

if (!isCopy(copy)) {
  throw new Error('Updater error copy is incomplete.')
}

const COPY: Copy = copy

function codedText(code: unknown, params: unknown): string | null {
  if (!isUpdaterFailureCode(code)) {
    return null
  }
  const values: Record<string, unknown> =
    typeof params === 'object' && params !== null ? Object.fromEntries(Object.entries(params)) : {}
  return COPY[code](
    (name) => (typeof values[name] === 'string' ? values[name] : null),
    (name) => (typeof values[name] === 'number' ? values[name] : null)
  )
}

/** Updater message text: known codes translate; unknown codes and older hosts keep the English message. */
export function updaterMessageText(source: {
  message: string
  messageCode?: unknown
  messageParams?: unknown
}): string {
  return codedText(source.messageCode, source.messageParams) ?? source.message
}

/** The install-instructions result already names its reason; unknown reasons keep main's English. */
export function linuxPackageCommandUnavailableText(instructions: {
  reason: LinuxPackageCommandUnavailableReason
  message: string
}): string {
  return (
    codedText(
      Object.hasOwn(COMMAND_UNAVAILABLE_CODES, instructions.reason)
        ? COMMAND_UNAVAILABLE_CODES[instructions.reason]
        : undefined,
      undefined
    ) ?? instructions.message
  )
}
