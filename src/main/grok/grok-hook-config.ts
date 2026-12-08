import type { HooksConfig } from '../agent-hooks/installation/configuration/hook-config-schema'
import { buildInstalledManagedHookEvents } from '../agent-hooks/installation/configuration/managed-hooks-json-events'

export const GROK_TOOL_EVENT_MATCHER = '.*'

export const GROK_EVENTS = [
  { eventName: 'SessionStart', definition: { hooks: [{ type: 'command', command: '' }] } },
  { eventName: 'UserPromptSubmit', definition: { hooks: [{ type: 'command', command: '' }] } },
  { eventName: 'Stop', definition: { hooks: [{ type: 'command', command: '' }] } },
  { eventName: 'StopCancelled', definition: { hooks: [{ type: 'command', command: '' }] } },
  { eventName: 'StopFailure', definition: { hooks: [{ type: 'command', command: '' }] } },
  { eventName: 'SessionEnd', definition: { hooks: [{ type: 'command', command: '' }] } },
  {
    // PreToolUse exposes in-flight tools and question waits that PostToolUse cannot observe.
    eventName: 'PreToolUse',
    definition: { matcher: GROK_TOOL_EVENT_MATCHER, hooks: [{ type: 'command', command: '' }] }
  },
  {
    eventName: 'PostToolUse',
    definition: { matcher: GROK_TOOL_EVENT_MATCHER, hooks: [{ type: 'command', command: '' }] }
  },
  {
    eventName: 'PostToolUseFailure',
    definition: { matcher: GROK_TOOL_EVENT_MATCHER, hooks: [{ type: 'command', command: '' }] }
  },
  { eventName: 'Notification', definition: { hooks: [{ type: 'command', command: '' }] } }
] as const

export function buildInstalledGrokConfig(
  config: HooksConfig,
  command: string,
  scriptFileName: string
): void {
  config.hooks = buildInstalledManagedHookEvents(config, GROK_EVENTS, command, scriptFileName)
}
