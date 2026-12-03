import { MiodCrashLoopError, wakeManagedMiodUnlessCrashLooping } from './miod-managed-crash-loop'
import { wakeStoppedManagedMiod } from './miod-managed-wake'
import type { MiodSlotOptions } from '../activation/miod-recovery-slot'

/** Already-active deploys launch nothing; wake that slot only on proven exit, including after reboot. Return whether it was started. */
export async function wakeAlreadyActiveMiod(
  options: MiodSlotOptions,
  /** SSH-managed hosts share the crash-loop brake with every other automatic wake. */
  managed?: { environmentId: string; hostLabel: string }
): Promise<boolean> {
  const wake = managed
    ? await wakeManagedMiodUnlessCrashLooping(managed.environmentId, managed.hostLabel, options)
    : await wakeStoppedManagedMiod(options)
  if (wake.outcome === 'crash-loop') {
    throw new MiodCrashLoopError(wake.detail)
  }
  if (wake.outcome === 'recovery-refused') {
    throw new Error(wake.reason)
  }
  return wake.outcome === 'started'
}
