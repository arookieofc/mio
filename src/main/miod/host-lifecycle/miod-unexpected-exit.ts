import { uptime } from 'node:os'
import type { MiodUnexpectedExit } from '../../../shared/remote-runtime/miod-lifecycle/miod-unexpected-exit'
import type { MiodLockRecord } from '../instance-lock/miod-instance-lock-record'

/** A reclaimed miod lock from this boot means that run died; without boot evidence a reboot cannot be ruled out. */
export function reclaimedUnexpectedExit(
  holder: MiodLockRecord,
  self: Pick<MiodLockRecord, 'bootId'>,
  // Linux reads the kernel boot time; elsewhere the OS uptime gives it.
  bootStartedAtMs: number = Date.now() - uptime() * 1000
): MiodUnexpectedExit | null {
  const sameBoot =
    holder.bootId && self.bootId
      ? holder.bootId === self.bootId
      : Date.parse(holder.acquiredAt) >= bootStartedAtMs
  return holder.role !== 'desktop' && sameBoot
    ? { pid: holder.pid, version: holder.version, acquiredAt: holder.acquiredAt }
    : null
}

let previousUnexpectedExit: MiodUnexpectedExit | null = null
let runFailed = false

/** A fatal stop keeps the instance lock, so the next start reports this run as unexpected. */
export function markMiodRunFailed(): void {
  runFailed = true
}

export function miodRunFailed(): boolean {
  return runFailed
}

/** Set once from the startup lock acquisition, before readiness publishes health. */
export function recordMiodPreviousUnexpectedExit(exit: MiodUnexpectedExit | null): void {
  previousUnexpectedExit = exit
}

export function miodPreviousUnexpectedExit(): MiodUnexpectedExit | null {
  return previousUnexpectedExit
}
