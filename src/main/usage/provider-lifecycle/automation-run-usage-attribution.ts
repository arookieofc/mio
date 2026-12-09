import {
  unavailableAutomationRunUsage,
  type AutomationRunUsage,
  type AutomationRunUsageProvider,
  type AutomationRunUsageUnavailableReason
} from '../../../shared/automations/history/automation-run'
import { shouldForceAutomationUsageScan } from './automation-usage-scan-forcing'

const AUTOMATION_ATTRIBUTION_WINDOW_MS = 5 * 60_000

export type AutomationUsageLookupInput = {
  worktreeId: string | null
  terminalSessionId: string | null
  startedAt: number | null
  completedAt: number | null
}

type AttributionSession = {
  sessionId: string
  firstTimestamp: string
  lastTimestamp: string
  locationBreakdown: { worktreeId: string | null }[]
}

type UsageStateAccess<Session extends AttributionSession> = {
  getState: () => {
    scanState: {
      enabled: boolean
      lastScanStartedAt: number | null
      lastScanCompletedAt: number | null
    }
    sessions: Session[]
  }
  refresh: (force: boolean) => Promise<{ lastScanError: string | null }>
  isScanning: () => boolean
}

type KnownUsage = Pick<
  AutomationRunUsage,
  | 'model'
  | 'inputTokens'
  | 'outputTokens'
  | 'cacheReadTokens'
  | 'cacheWriteTokens'
  | 'reasoningOutputTokens'
  | 'totalTokens'
  | 'estimatedCostUsd'
  | 'estimatedCostSource'
>

export async function resolveProviderAutomationRunUsage<Session extends AttributionSession>(
  provider: AutomationRunUsageProvider,
  input: AutomationUsageLookupInput,
  access: UsageStateAccess<Session>,
  buildKnownUsage: (session: Session, locations: Session['locationBreakdown']) => KnownUsage
): Promise<AutomationRunUsage> {
  const collectedAt = Date.now()
  const unavailable = (
    reason: AutomationRunUsageUnavailableReason,
    message: string
  ): AutomationRunUsage => unavailableAutomationRunUsage(collectedAt, provider, reason, message)
  const providerLabel = provider === 'claude' ? 'Claude' : 'Codex'

  if (!access.getState().scanState.enabled) {
    return unavailable('usage_not_enabled', `${providerLabel} usage tracking is not enabled.`)
  }
  if (!input.worktreeId || !input.startedAt || !input.completedAt) {
    return unavailable('no_matching_session', 'Run session metadata is incomplete.')
  }

  const scanState = await access.refresh(
    shouldForceAutomationUsageScan(
      access.getState().scanState,
      input.completedAt,
      access.isScanning()
    )
  )
  if (scanState.lastScanError) {
    return unavailable('scan_failed', scanState.lastScanError)
  }

  const windowStart = input.startedAt - AUTOMATION_ATTRIBUTION_WINDOW_MS
  const windowEnd = input.completedAt + AUTOMATION_ATTRIBUTION_WINDOW_MS
  const candidates = access.getState().sessions.filter((session) => {
    const first = new Date(session.firstTimestamp).getTime()
    const last = new Date(session.lastTimestamp).getTime()
    if (!Number.isFinite(first) || !Number.isFinite(last)) {
      return false
    }
    if (session.sessionId === input.terminalSessionId) {
      return true
    }
    if (first < windowStart || first > windowEnd || last > windowEnd) {
      return false
    }
    return session.locationBreakdown.some((entry) => entry.worktreeId === input.worktreeId)
  })
  if (candidates.length === 0) {
    return unavailable('no_matching_session', `No ${providerLabel} usage session matched this run.`)
  }
  if (candidates.length > 1) {
    return unavailable(
      'ambiguous_session',
      `Multiple ${providerLabel} usage sessions matched this run window.`
    )
  }

  const session = candidates[0]
  const scopedLocations = session.locationBreakdown.filter(
    (entry) => entry.worktreeId === input.worktreeId
  )
  const locations = scopedLocations.length > 0 ? scopedLocations : session.locationBreakdown
  return {
    status: 'known',
    provider,
    ...buildKnownUsage(session, locations),
    providerSessionId: session.sessionId,
    attribution: 'provider_session_time_window',
    collectedAt,
    unavailableReason: null,
    unavailableMessage: null
  }
}
