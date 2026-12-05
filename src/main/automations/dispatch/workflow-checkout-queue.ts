import {
  isFinalAutomationRunStatus,
  type AutomationRun
} from '../../../shared/automations/history/automation-run'

/** Runs arrive newest first. Active rows remain reservations when the host restarts. */
export function checkoutQueueHeads(runs: readonly AutomationRun[], launching: ReadonlySet<string>) {
  const occupied = new Set(launching)
  for (const run of runs) {
    if (
      run.checkoutReservation &&
      !isFinalAutomationRunStatus(run.status) &&
      run.status !== 'pending'
    ) {
      occupied.add(run.checkoutReservation.key)
    }
  }
  const heads: AutomationRun[] = []
  for (const run of runs.toReversed()) {
    const key = run.checkoutReservation?.key
    if (run.status === 'pending' && key && !occupied.has(key)) {
      heads.push(run)
      occupied.add(key)
    }
  }
  return heads
}

export class WorkflowCheckoutQueue {
  private readonly launching = new Set<string>()

  constructor(
    private readonly list: () => AutomationRun[],
    private readonly launch: (run: AutomationRun) => Promise<void> | undefined
  ) {}

  drain(): void {
    for (const run of checkoutQueueHeads(this.list(), this.launching)) {
      const key = run.checkoutReservation!.key
      this.launching.add(key)
      const started = this.launch(run)
      if (!started) {
        this.launching.delete(key)
        continue
      }
      void started.then(
        () => {
          this.launching.delete(key)
          this.drain()
        },
        (error: unknown) => {
          this.launching.delete(key)
          console.error('[automations] checkout dispatch failed', error)
        }
      )
    }
  }
}
