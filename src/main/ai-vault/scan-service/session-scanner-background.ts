import type { AiVaultListResult } from '../../../shared/ai-vault/contracts/ai-vault-types'
import type {
  AiVaultSessionTitleRequest,
  AiVaultSessionTitlesResult
} from '../../../shared/ai-vault/contracts/ai-vault-session-title'

import {
  clearAiVaultServiceRestartCircuit,
  invalidateAiVaultServiceCache,
  resolveAiVaultSessionTitlesInService,
  scanAiVaultSessionsInService
} from './session-scanner-service-spawn'
import type { AiVaultServiceScanOptions } from './session-scanner-service-protocol'

import type { LocalAiVaultScanProgressHandle } from '../scan-lifecycle/ai-vault-local-scan-progress'

// Let forced refreshes retry after a local service circuit opens.
export function clearAiVaultBackgroundRestartCircuit(): void {
  clearAiVaultServiceRestartCircuit()
}

export function scanAiVaultSessionsInBackground(
  options: AiVaultServiceScanOptions,
  signal?: AbortSignal,
  progress?: LocalAiVaultScanProgressHandle
): Promise<AiVaultListResult> {
  return scanAiVaultSessionsInService(options, signal, progress)
}

export function resolveAiVaultSessionTitlesInBackground(
  requests: AiVaultSessionTitleRequest[],
  signal?: AbortSignal
): Promise<AiVaultSessionTitlesResult> {
  return resolveAiVaultSessionTitlesInService(requests, signal)
}

export function invalidateAiVaultBackgroundCache(paths: string[]): Promise<void> {
  return invalidateAiVaultServiceCache(paths)
}
