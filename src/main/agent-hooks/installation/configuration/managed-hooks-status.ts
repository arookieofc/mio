import type {
  AgentHookInstallState,
  AgentHookInstallStatus,
  AgentHookTarget
} from '../../../../shared/agent-hook-listener/configuration/agent-hook-types'
import type { HooksConfig } from './hook-config-schema'

export function getManagedHooksStatus(
  agent: AgentHookTarget,
  config: HooksConfig,
  configPath: string,
  command: string,
  events: readonly { eventName: string }[]
): AgentHookInstallStatus {
  const missing: string[] = []
  let presentCount = 0
  for (const event of events) {
    const definitions = Array.isArray(config.hooks?.[event.eventName])
      ? config.hooks[event.eventName]!
      : []
    const hasCommand = definitions.some((definition) =>
      (definition.hooks ?? []).some((hook) => hook.command === command)
    )
    if (hasCommand) {
      presentCount += 1
    } else {
      missing.push(event.eventName)
    }
  }

  let state: AgentHookInstallState
  let detail: string | null
  if (missing.length === 0) {
    state = 'installed'
    detail = null
  } else if (presentCount === 0) {
    state = 'not_installed'
    detail = null
  } else {
    state = 'partial'
    detail = `Managed hook missing for events: ${missing.join(', ')}`
  }
  return { agent, state, configPath, managedHooksPresent: presentCount > 0, detail }
}
