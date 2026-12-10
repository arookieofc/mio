export function createDefaultUsageProviderState(schemaVersion: number) {
  const processedFiles: never[] = []
  const sessions: never[] = []
  const dailyAggregates: never[] = []
  return {
    schemaVersion,
    worktreeFingerprint: null,
    processedFiles,
    sessions,
    dailyAggregates,
    scanState: {
      enabled: false,
      lastScanStartedAt: null,
      lastScanCompletedAt: null,
      lastScanError: null
    }
  }
}
