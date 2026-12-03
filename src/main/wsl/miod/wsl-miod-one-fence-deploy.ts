/**
 * A same-version WSL connect takes one activation fence instead of two: the deploy confirms the
 * slot is installed and skips its own fence, then the wake's fence re-reads the record and starts
 * the slot if it stopped. A fence the snapshot saw held, another version active by then, or a busy
 * fence all run the full deploy and wake, as before.
 */
import type { MiodActivationRecord } from '../../managed-server/activation/miod-activation-record'
import { wakeExpectedMiodUnderOneFence } from '../../managed-server/lifecycle/miod-managed-wake'
import type {
  MiodDeployOptions,
  MiodDeployResult
} from '../../managed-server/install/miod-remote-deploy'
import type { MiodSlotOptions } from '../../managed-server/activation/miod-recovery-slot'

type DeployExtra = Pick<MiodDeployOptions, 'preRead' | 'sameVersionFencedByCaller'>

export async function deployWslMiodWithOneFence(
  slot: MiodSlotOptions,
  deploy: (extra: DeployExtra) => Promise<MiodDeployResult>,
  hinted: { preRead?: { record: MiodActivationRecord; fenceOpen: boolean } }
): Promise<{ deployed: MiodDeployResult; woken: boolean }> {
  if (!hinted.preRead?.fenceOpen) {
    return { deployed: await deploy(hinted), woken: false }
  }
  const first = await deploy({ ...hinted, sameVersionFencedByCaller: true })
  if (first.outcome !== 'already-active') {
    return { deployed: first, woken: false }
  }
  const wake = await wakeExpectedMiodUnderOneFence(slot, first.fullVersion)
  if (wake.outcome === 'replan' || wake.outcome === 'fenced') {
    // The host moved since the snapshot, so this deploy takes no hints.
    return { deployed: await deploy({}), woken: false }
  }
  if (wake.outcome === 'recovery-refused') {
    throw new Error(wake.reason)
  }
  return { deployed: first, woken: true }
}
