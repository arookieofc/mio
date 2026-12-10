/** Report active bridging once per target per UTC day to measure relay retirement. COMPAT(legacy-relay-bridge): revisit 2027-01-15. */

type ActivityReport = (targetId: string, phase: 'active', terminals: number) => void

const reportedDayByTarget = new Map<string, string>()

export function reportDailyRelayActivity(
  targetId: string,
  liveTerminals: number,
  report: ActivityReport
): void {
  const day = new Date().toISOString().slice(0, 10)
  if (liveTerminals <= 0 || reportedDayByTarget.get(targetId) === day) {
    return
  }
  reportedDayByTarget.set(targetId, day)
  report(targetId, 'active', liveTerminals)
}
