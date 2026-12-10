export const ORDERED_ACCOUNT_PROVIDERS = ['claude', 'codex'] as const
export type OrderedAccountProvider = (typeof ORDERED_ACCOUNT_PROVIDERS)[number]
export type ProviderAccountOrder = Partial<Record<OrderedAccountProvider, string[]>>

export function sortProviderAccountSummaries<T extends { id: string; updatedAt: number }>(
  accounts: T[],
  savedIds: unknown
): T[] {
  return normalizeProviderAccountOrder(
    accounts.sort((first, second) => second.updatedAt - first.updatedAt),
    savedIds
  )
}

export function normalizeProviderAccountOrder<T extends { id: string }>(
  accounts: T[],
  savedIds: unknown
): T[] {
  if (!Array.isArray(savedIds) || savedIds.length === 0) {
    return accounts
  }
  const remaining = new Map(accounts.map((account) => [account.id, account]))
  const ordered: T[] = []
  for (const id of savedIds) {
    const account = remaining.get(id)
    if (account) {
      ordered.push(account)
      remaining.delete(id)
    }
  }
  return ordered.concat([...remaining.values()])
}

export function isCompleteProviderAccountOrder(
  accounts: readonly { id: string }[],
  ids: readonly string[]
): boolean {
  const requested = new Set(ids)
  return (
    requested.size === ids.length &&
    accounts.length === requested.size &&
    accounts.every((account) => requested.delete(account.id))
  )
}

export function applyProviderAccountViewOrder(
  orderedAccounts: readonly { id: string }[],
  viewIds: readonly string[]
): string[] {
  const view = new Set(viewIds)
  let next = 0
  return orderedAccounts.map(({ id }) => (view.has(id) ? viewIds[next++] : id))
}
