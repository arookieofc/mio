import '../../../../shared/concurrency/abort-signal-reason'
import '../../../../shared/remote-runtime/remote-runtime-client-error'
import { RuntimeEnvironmentSetupGuardError } from '../../../../shared/remote-runtime/host-catalog/runtime-environment-subscription-setup'
import '../../../../shared/remote-runtime/host-store/runtime-environment-store'
import type { resolveEnvironment } from '../../../../shared/remote-runtime/host-store/runtime-environment-store'
import '../../../../shared/remote-runtime/host-store/runtime-environment-store-records'
import '../connectivity/runtime-environment-manual-disconnect'
import { getPreferredPairedRuntimeConnection } from '../../../../shared/remote-runtime/host-catalog/runtime-environments'
import { getAcceptedRuntimeEnvironmentCapabilityOutcome } from '../connections/runtime-environment-capability-evidence'
import { getRuntimeEnvironmentStatusSnapshot } from '../connections/runtime-environment-request-connections'

export function assertCrewSourceCurrent(
  environment: Awaited<ReturnType<typeof resolveEnvironment>>
): void {
  const connection = getPreferredPairedRuntimeConnection(environment)
  const accepted = getAcceptedRuntimeEnvironmentCapabilityOutcome(
    environment.id,
    connection,
    environment.runtimeId
  )
  if (accepted?.kind === 'unsupported') {
    throw new RuntimeEnvironmentSetupGuardError('Shared control is unavailable on this server', {
      kind: 'host-unsupported'
    })
  }
  const snapshot = getRuntimeEnvironmentStatusSnapshot(environment.id)
  if (
    accepted?.kind !== 'supported' ||
    environment.runtimeId === null ||
    !snapshot ||
    snapshot.retired ||
    snapshot.verification !== 'verified' ||
    snapshot.transport !== 'ready' ||
    snapshot.pairingRevision !== (environment.pairingRevision ?? environment.createdAt) ||
    snapshot.status?.runtimeId !== environment.runtimeId
  ) {
    throw new RuntimeEnvironmentSetupGuardError('The verified runtime session is unavailable', {
      kind: 'source-retired'
    })
  }
}
