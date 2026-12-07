import type { PreloadApi } from '../../../../../shared/desktop-api/api-types'
import type { MiniMaxCredentialsStatus } from '../../../../../shared/agent-accounts/usage-credentials/minimax-credentials-status'
import type { ZcodePlanCredentialsStatus } from '../../../../../shared/agent-accounts/usage-credentials/zcode-plan-sites'
import { hasRuntimeRpcErrorCode } from '../../../../../shared/remote-runtime/rpc/runtime-rpc-error-code'
import { callRuntimeResult } from '../../runtime/client/web-runtime-calls'
import { requireActiveEnvironmentOrNull } from '../../runtime/client/web-runtime-session'

const CREDENTIALS_TIMEOUT_MS = 15_000

const MINIMAX_NOT_CONFIGURED: MiniMaxCredentialsStatus = {
  configured: false,
  cookieConfigured: false,
  apiKeyConfigured: false,
  cookieProtection: null,
  apiKeyProtection: null
}

const ZCODE_NOT_CONFIGURED: ZcodePlanCredentialsStatus = {
  detailsUnavailable: true,
  apiKeyConfigured: false,
  zcodeCliConfigured: false,
  apiKeyProtection: null
}

const OPENCODE_GO_NOT_CONFIGURED = { apiKeyConfigured: false }

export function createMiniMaxCredentialsApi(): NonNullable<
  Partial<PreloadApi>['minimaxCredentials']
> {
  return {
    getStatus: async () => {
      if (!requireActiveEnvironmentOrNull()) {
        return MINIMAX_NOT_CONFIGURED
      }
      try {
        return await callRuntimeResult<MiniMaxCredentialsStatus>(
          'accounts.minimaxCredentialsStatus',
          null,
          CREDENTIALS_TIMEOUT_MS
        )
      } catch (error) {
        if (hasRuntimeRpcErrorCode(error, 'method_not_found')) {
          return MINIMAX_NOT_CONFIGURED
        }
        throw error
      }
    },
    saveCookie: (cookie) =>
      callRuntimeResult<MiniMaxCredentialsStatus>(
        'accounts.minimaxSaveSessionCookie',
        { cookie },
        CREDENTIALS_TIMEOUT_MS
      ),
    clearCookie: () =>
      callRuntimeResult<MiniMaxCredentialsStatus>(
        'accounts.minimaxClearSessionCookie',
        null,
        CREDENTIALS_TIMEOUT_MS
      ),
    saveApiKey: (apiKey) =>
      callRuntimeResult<MiniMaxCredentialsStatus>(
        'accounts.minimaxSaveApiKey',
        { apiKey },
        CREDENTIALS_TIMEOUT_MS
      ),
    clearApiKey: () =>
      callRuntimeResult<MiniMaxCredentialsStatus>(
        'accounts.minimaxClearApiKey',
        null,
        CREDENTIALS_TIMEOUT_MS
      )
  }
}

export function createZcodePlanCredentialsApi(): PreloadApi['zcodePlanCredentials'] {
  return {
    getStatus: async () => {
      if (!requireActiveEnvironmentOrNull()) {
        return ZCODE_NOT_CONFIGURED
      }
      try {
        return await callRuntimeResult<ZcodePlanCredentialsStatus>(
          'accounts.zcodePlanCredentialsStatus',
          null,
          CREDENTIALS_TIMEOUT_MS
        )
      } catch (error) {
        if (hasRuntimeRpcErrorCode(error, 'method_not_found')) {
          return ZCODE_NOT_CONFIGURED
        }
        throw error
      }
    },
    saveApiKey: (apiKey) =>
      callRuntimeResult<ZcodePlanCredentialsStatus>(
        'accounts.zcodePlanSaveApiKey',
        { apiKey },
        CREDENTIALS_TIMEOUT_MS
      ),
    clearApiKey: () =>
      callRuntimeResult<ZcodePlanCredentialsStatus>(
        'accounts.zcodePlanClearApiKey',
        null,
        CREDENTIALS_TIMEOUT_MS
      )
  }
}

export function createOpenCodeGoCredentialsApi(): PreloadApi['opencodeGoCredentials'] {
  return {
    getStatus: async () => {
      if (!requireActiveEnvironmentOrNull()) {
        return OPENCODE_GO_NOT_CONFIGURED
      }
      try {
        return await callRuntimeResult<{ apiKeyConfigured: boolean }>(
          'accounts.opencodeGoCredentialsStatus',
          null,
          CREDENTIALS_TIMEOUT_MS
        )
      } catch (error) {
        if (hasRuntimeRpcErrorCode(error, 'method_not_found')) {
          return OPENCODE_GO_NOT_CONFIGURED
        }
        throw error
      }
    },
    saveApiKey: (apiKey) =>
      callRuntimeResult<{ apiKeyConfigured: boolean }>(
        'accounts.opencodeGoSaveApiKey',
        { apiKey },
        CREDENTIALS_TIMEOUT_MS
      ),
    clearApiKey: () =>
      callRuntimeResult<{ apiKeyConfigured: boolean }>(
        'accounts.opencodeGoClearApiKey',
        null,
        CREDENTIALS_TIMEOUT_MS
      )
  }
}
