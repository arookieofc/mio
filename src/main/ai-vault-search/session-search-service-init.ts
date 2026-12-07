import { LOCAL_EXECUTION_HOST_ID } from '../../shared/execution-host/execution-host'
import type { AiVaultSessionSearchInit } from '../ai-vault/scan-service/session-scanner-service-protocol'
import { sessionSearchPolicy } from './session-search-policy'

// Keep early imports inert until the composition root installs the data path.
let databasePath: string | null = null

export function sessionSearchServiceInit(): AiVaultSessionSearchInit | null {
  return databasePath
    ? {
        databasePath,
        settings: sessionSearchPolicy(),
        roots: { executionHostId: LOCAL_EXECUTION_HOST_ID }
      }
    : null
}
