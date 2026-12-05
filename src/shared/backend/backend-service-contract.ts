import { z } from 'zod'
import { lazyZodSchema } from '../schema/lazy-zod-schema'
import type { AutomationRunUsage } from '../automations/history/automation-run'

export type BackendConnectionPurpose = 'demand' | 'recovery'
export type BackendConnectionDetail = { initial?: boolean; unavailable?: boolean }
export type BackendConnectionListener = (
  connected: boolean,
  detail?: BackendConnectionDetail
) => void

export const UsageProviderSchema = lazyZodSchema(() =>
  z.enum(['claudeUsage', 'codexUsage', 'openCodeUsage', 'museUsage'])
)
export type UsageProviderKey = z.infer<typeof UsageProviderSchema>
/** A renderer-privileged usage call (`<provider>:<action>`); the usage service rejects anything else. */
export const UsageCallParams = lazyZodSchema(() =>
  z.object({
    method: z.string().min(1).max(128),
    params: z.unknown().optional()
  })
)
export type UsageCall = z.infer<typeof UsageCallParams>
export type AutomationUsageInput = {
  worktreeId: string | null
  terminalSessionId: string | null
  startedAt: number | null
  completedAt: number | null
}
export type AutomationUsageClient = {
  getAutomationRunUsage(input: AutomationUsageInput): Promise<AutomationRunUsage>
}
