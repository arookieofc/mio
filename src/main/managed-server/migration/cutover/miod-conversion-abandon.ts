/** Registered destinations must abort/prove empty, then unregister before fence release so later starts cannot reclaim the host. Never-registered destinations held nothing. */
import { removeManagedMiodEnvironment } from '../../../../shared/remote-runtime/host-store/runtime-environment-managed-miod-store'
import { listEnvironments } from '../../../../shared/remote-runtime/host-store/runtime-environment-store'
import type { KnownRuntimeEnvironment } from '../../../../shared/remote-runtime/host-catalog/runtime-environments'
import { closeMiodManagedTunnel } from '../../lifecycle/miod-managed-tunnel'
import {
  abortMiodMigrationCutover,
  type MiodMigrationAbortResult,
  type MiodMigrationCutoverContext,
  type MiodMigrationDestinationCatalog
} from './miod-migration-cutover-coordinator'
import { findMiodMigrationSourceCutoverForTarget } from '../../../persistence/migrating-miod-catalog/cutover-journals/miod-migration-cutover-journal'
import {
  releaseMiodMigrationFence,
  releaseUndeployedMigrationFence
} from '../../../ssh/migration-source/miod-migration-source-fence'

export async function abandonMiodConversion(args: {
  userDataPath: string
  store: MiodMigrationCutoverContext['store']
  claims: MiodMigrationCutoverContext['claims']
  targetId: string
  destinationFor: (environment: KnownRuntimeEnvironment) => MiodMigrationDestinationCatalog
}): Promise<MiodMigrationAbortResult | 'none'> {
  const cutover = findMiodMigrationSourceCutoverForTarget(args.userDataPath, args.targetId)
  // Committed delta chains resolve only through the delta flow.
  if (!cutover || cutover.supersedesMigrationId) {
    return 'none'
  }
  const isRegistered = async (id: string): Promise<boolean> =>
    (await listEnvironments(args.userDataPath)).some((entry) => entry.id === id)
  const environment = (await listEnvironments(args.userDataPath)).find(
    (entry) => entry.id === cutover.destinationEnvironmentId
  )
  if (!environment) {
    await releaseUndeployedMigrationFence({ ...args, isDestinationRegistered: isRegistered })
    return 'none'
  }
  const context = { ...args, destination: args.destinationFor(environment) }
  return abortMiodMigrationCutover(context, cutover.migrationId, async (aborted) => {
    await closeMiodManagedTunnel(environment.id).catch(() => undefined)
    await removeManagedMiodEnvironment(args.userDataPath, environment.id)
    await releaseMiodMigrationFence(context, aborted)
  })
}
