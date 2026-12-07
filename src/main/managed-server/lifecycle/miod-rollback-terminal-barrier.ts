// Pre-stop census can go stale; only fenced idle-daemon retirement proves snapshot replacement safe.

import { settleMiodDecommissionStop } from './miod-decommission-stop'
import type { MiodSlotOptions } from '../activation/miod-recovery-slot'
import type { MiodManagedStopContext } from '../../../shared/remote-runtime/miod-lifecycle/miod-stop-request'

type MiodRollbackBarrier =
  | { state: 'retired' }
  | { state: 'withdrawn'; reason: string }
  /** Stop underway or unconfirmed; retain the fence. */
  | { state: 'unsettled'; reason: string }
  /** Exit without proof of idle terminals requires restarting the incumbent. */
  | { state: 'unproven'; reason: string }

export async function stopIncumbentBehindTerminalBarrier(
  options: MiodSlotOptions,
  transactionId: string,
  context: MiodManagedStopContext
): Promise<MiodRollbackBarrier> {
  const settlement = await settleMiodDecommissionStop(options, {
    schemaVersion: 1,
    transactionId,
    ...context,
    retireIdleDaemon: true
  })
  if (settlement.state === 'withdrawn' || settlement.state === 'unsettled') {
    return { state: settlement.state, reason: settlement.reason }
  }
  if (settlement.retirement === 'retired') {
    return { state: 'retired' }
  }
  return {
    state: 'unproven',
    reason:
      `miod ${context.version} stopped, but its terminal daemon reported ` +
      `${settlement.retirement} work at the stop, so the older snapshot was not restored.`
  }
}
