import type { AiVaultListResult } from '../../../shared/ai-vault/contracts/ai-vault-types'
import type { ExecutionHostId } from '../../../shared/execution-host/execution-host'
import '../parsing/session-scanner-accumulator'
import '../../../shared/ai-vault/scanning/ai-vault-session-depth'

// Restamp the shared host-local cache for runtime callers, preserving the scanner's session-ID recipe.
export function restampAiVaultListResult(
  result: AiVaultListResult,
  executionHostId: ExecutionHostId
): AiVaultListResult {
  return {
    sessions: result.sessions.map((session) =>
      session.executionHostId === executionHostId
        ? session
        : {
            ...session,
            executionHostId,
            id: `${executionHostId}:${session.agent}:${session.sessionId}:${session.filePath}`
          }
    ),
    ...(result.hiddenRowCount ? { hiddenRowCount: result.hiddenRowCount } : {}),
    issues: result.issues.map((issue) => ({ ...issue, executionHostId })),
    scannedAt: result.scannedAt
  }
}
