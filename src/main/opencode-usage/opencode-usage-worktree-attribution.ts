import { attributeUsageEvent } from '../usage/worktree-attribution/usage-event-attribution'
import type { UsageScanWorktreeRef } from '../usage/provider-lifecycle/usage-provider-contract'
import type { UsageWorktreeResolver } from '../usage/worktree-attribution/usage-worktree-resolver'
import type { OpenCodeUsageAttributedEvent, OpenCodeUsageParsedEvent } from './types'

export type OpenCodeUsageWorktreeRef = UsageScanWorktreeRef

export async function attributeOpenCodeUsageEvent(
  event: OpenCodeUsageParsedEvent,
  resolveWorktree: UsageWorktreeResolver
): Promise<OpenCodeUsageAttributedEvent | null> {
  return attributeUsageEvent(event, resolveWorktree)
}
