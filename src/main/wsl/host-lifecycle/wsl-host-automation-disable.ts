/**
 * Undo's host step for automations: a released move's automations run here again, so the host's
 * copies turn off first, or each would run twice, once on each side of the same files.
 */
import {
  AUTOMATION_NOT_FOUND,
  ShownAutomationSchema,
  openWslHostAutomationApi
} from './wsl-host-automation-enable'

/** Each one's state on the host, the user's latest choice; one deleted there reads `deleted`. */
export async function readWslHostAutomationStates(
  userDataPath: string,
  environmentId: string,
  automationIds: readonly string[]
): Promise<Record<string, boolean | 'deleted'>> {
  const states: Record<string, boolean | 'deleted'> = {}
  if (automationIds.length === 0) {
    return states
  }
  const request = await openWslHostAutomationApi(userDataPath, environmentId)
  for (const id of automationIds) {
    const shown = await request('automation.show', { id })
    if (!shown.ok) {
      if (!shown.error.message.includes(AUTOMATION_NOT_FOUND)) {
        throw new Error(`wsl_move_automation_read_failed:${shown.error.message}`)
      }
      // Deleted on the host: undo keeps the local copy off, even over an earlier attempt's choice.
      states[id] = 'deleted'
      continue
    }
    states[id] = ShownAutomationSchema.parse(shown.result).automation.enabled
  }
  return states
}
