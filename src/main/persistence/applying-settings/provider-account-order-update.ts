import {
  isCompleteProviderAccountOrder,
  normalizeProviderAccountOrder,
  ORDERED_ACCOUNT_PROVIDERS
} from '../../../shared/agent-accounts/provider-account-order'
import type { GlobalSettings } from '../../../shared/settings/global-settings-types'
import { ProviderAccountOrderUpdateSchema } from '../../../shared/settings/provider-account-order-schema'

const ROSTER_KEYS = {
  claude: 'claudeManagedAccounts',
  codex: 'codexManagedAccounts'
} as const

export function applyProviderAccountOrderUpdate(
  current: GlobalSettings,
  updates: Partial<GlobalSettings>
): void {
  if (
    !('providerAccountOrder' in updates) &&
    updates.claudeManagedAccounts === undefined &&
    updates.codexManagedAccounts === undefined
  ) {
    return
  }
  const requested = ProviderAccountOrderUpdateSchema.parse(updates.providerAccountOrder ?? {})
  const order = { ...current.providerAccountOrder }
  let changed = false
  for (const provider of ORDERED_ACCOUNT_PROVIDERS) {
    const rosterKey = ROSTER_KEYS[provider]
    const ids = requested[provider]
    const previous = order[provider]
    if (ids && !isCompleteProviderAccountOrder(current[rosterKey], ids)) {
      throw new Error('Accounts changed. Refresh the account list and try again.')
    }
    const saved = ids ?? previous
    const nextAccounts = updates[rosterKey]
    if (!saved) {
      continue
    }
    const next = nextAccounts
      ? normalizeProviderAccountOrder<{ id: string }>(nextAccounts, saved).map(({ id }) => id)
      : saved
    if (previous?.length !== next.length || next.some((id, index) => id !== previous[index])) {
      order[provider] = next
      changed = true
    }
  }
  if (changed) {
    updates.providerAccountOrder = order
  } else {
    delete updates.providerAccountOrder
  }
}
