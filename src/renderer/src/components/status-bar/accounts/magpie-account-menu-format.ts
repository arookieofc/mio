import { useAppStore } from '@/store/index'
import { MAGPIE_ACCOUNTS_SECTION_ID } from '@/components/settings/magpie/magpie-search'
import type { UsagePercentageDisplay } from '../../../../../shared/agent-usage/display/usage-percentage-display'
import type {
  MagpieAccountQuotaWindow,
  MagpieSubscriptionAccount
} from '../../../../../shared/magpie/magpie-types'
import type { RuntimeClientTarget } from '../../../../../shared/remote-runtime/host-catalog/runtime-client-target'

export type MagpieAccountDisplay = {
  target: string
  label: string
  detail: string | null
}

export function filterMagpieAccountsForAgent(
  accounts: readonly MagpieSubscriptionAccount[],
  agent: string
): MagpieSubscriptionAccount[] {
  const normalized = agent.trim().toLowerCase()
  return accounts.filter((account) => account.agent.trim().toLowerCase() === normalized)
}

export function parseMagpieAccountDisplay(
  account: Pick<MagpieSubscriptionAccount, 'user' | 'plan'>
): MagpieAccountDisplay {
  const parts = account.user
    .split('·')
    .map((part) => part.trim())
    .filter((part) => part.length > 0)
  const primary = parts[0] ?? account.user.trim()
  const detailParts = parts.slice(1)
  const normalizedPlan = account.plan?.trim()
  if (
    normalizedPlan &&
    !detailParts.some((part) => part.toLowerCase() === normalizedPlan.toLowerCase())
  ) {
    detailParts.push(normalizedPlan)
  }
  return {
    target: primary,
    label: primary,
    detail: detailParts.length > 0 ? detailParts.join(' · ') : null
  }
}

export function formatMagpieWindowSummary(
  windows: readonly MagpieAccountQuotaWindow[],
  display: UsagePercentageDisplay
): string | null {
  const formatted: string[] = []
  for (const window of windows) {
    const rawPercent =
      display === 'used'
        ? (window.used ?? (window.remaining !== null ? 100 - window.remaining : null))
        : (window.remaining ?? (window.used !== null ? 100 - window.used : null))
    if (rawPercent === null || !Number.isFinite(rawPercent)) {
      continue
    }
    const clamped = Math.max(0, Math.min(100, Math.round(rawPercent)))
    formatted.push(`${window.name} ${clamped}%`)
    if (formatted.length >= 2) {
      break
    }
  }
  return formatted.length > 0 ? formatted.join(' · ') : null
}

export function openMagpieAccountsSettings(hostScope: RuntimeClientTarget): void {
  const { openSettingsTarget, openSettingsPage } = useAppStore.getState()
  openSettingsTarget({
    pane: 'magpie',
    repoId: null,
    sectionId: MAGPIE_ACCOUNTS_SECTION_ID,
    hostScope
  })
  openSettingsPage()
}
