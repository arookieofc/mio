import { computeAgentSessionPayloadFingerprint } from '../../../../../shared/agent-session/lifecycle/operations/agent-session-mutation-envelope'
import { HOST_TEST_SESSION as DEFAULT_SESSION } from './structured-agent-session-host-test-data.test-fixture'

/** Build a queued-message request envelope carrying the fixture's stable payload fingerprint. */
export function queuedRigEnvelope(
  fields: Record<string, unknown>,
  method: string,
  clientOperationId: string,
  sessionId = DEFAULT_SESSION
) {
  return {
    sessionId,
    clientOperationId,
    expectedRuntimeFence: 1,
    payloadFingerprint: computeAgentSessionPayloadFingerprint({ method, sessionId, fields })
  }
}
