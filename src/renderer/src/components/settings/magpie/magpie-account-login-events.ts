import type {
  MagpieAccountLoginEvent,
  MagpieSubscriptionAccount
} from '../../../../../shared/magpie/magpie-types'

function isMagpieSubscriptionAccount(value: unknown): value is MagpieSubscriptionAccount {
  if (typeof value !== 'object' || value === null) {
    return false
  }
  return (
    'agent' in value &&
    typeof value.agent === 'string' &&
    'user' in value &&
    typeof value.user === 'string' &&
    'active' in value &&
    typeof value.active === 'boolean' &&
    'on' in value &&
    typeof value.on === 'boolean' &&
    'windows' in value &&
    Array.isArray(value.windows)
  )
}

export function parseAccountLoginEvent(raw: unknown): MagpieAccountLoginEvent | null {
  if (typeof raw !== 'object' || raw === null || !('type' in raw)) {
    return null
  }
  const type = raw.type
  if (type === 'started' && 'agent' in raw && typeof raw.agent === 'string') {
    return { type: 'started', agent: raw.agent }
  }
  if (type === 'output' && 'line' in raw && typeof raw.line === 'string') {
    const authUrl = 'authUrl' in raw && typeof raw.authUrl === 'string' ? raw.authUrl : null
    const deviceCode =
      'deviceCode' in raw && typeof raw.deviceCode === 'string' ? raw.deviceCode : null
    return { type: 'output', line: raw.line, authUrl, deviceCode }
  }
  if (
    type === 'done' &&
    'ok' in raw &&
    typeof raw.ok === 'boolean' &&
    'message' in raw &&
    typeof raw.message === 'string'
  ) {
    const accounts =
      'accounts' in raw && Array.isArray(raw.accounts)
        ? raw.accounts.filter(isMagpieSubscriptionAccount)
        : undefined
    return { type: 'done', ok: raw.ok, message: raw.message, accounts }
  }
  return null
}
