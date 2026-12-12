import { isTuiAgent } from '../../../../../../shared/agent-launch/catalog/tui-agent-config'
import { nativeChatPreferenceFor } from '../../../../../../shared/agent-launch/choices/structured-native-chat-launch-route'
import { AGENT_SESSION_PROVIDER_HANDLE_PROVIDERS } from '../../../../../../shared/agent-session/lifecycle/provider-handles/agent-session-provider-handle'
import {
  structuredAgentLaunchSupport,
  type AgentLaunchRoutingInput
} from '@/lib/agent-session/launch/routing/agent-launch-routing'
import { STRUCTURED_AGENT_SESSION_REGISTERED_AGENTS_RUNTIME_CAPABILITY as CATALOG } from '../../../../../../shared/agent-session/capabilities/structured-agent-session-surface-capabilities'
import type { HostChatAnswer } from '../../../../../../shared/agent-launch/picker/agent-launch-picker-rows'

export function chatAgentsForMenu(
  input: AgentLaunchRoutingInput,
  settings: AgentLaunchRoutingInput['settings'],
  localCatalog: readonly string[] | undefined,
  hostCatalog: readonly string[] | undefined
) {
  if (input.localSshChat) {
    return AGENT_SESSION_PROVIDER_HANDLE_PROVIDERS
  }
  const preferred = Object.keys(settings?.nativeChatProviders ?? {}).filter((agent) =>
    nativeChatPreferenceFor(settings, agent)
  )
  return [
    ...new Set([
      ...AGENT_SESSION_PROVIDER_HANDLE_PROVIDERS,
      ...(localCatalog ?? []),
      ...(hostCatalog ?? []),
      ...preferred
    ])
  ].filter(isTuiAgent)
}

export function hostChatAnswer(input: AgentLaunchRoutingInput): HostChatAnswer {
  const support = structuredAgentLaunchSupport(input)
  if (support.supported) {
    return 'yes'
  }
  switch (support.blocker) {
    case 'runtime-capability-unknown':
      return 'not-yet-known'
    case 'agent-without-structured-session':
      return !input.hostStructuredAgents && input.hostCapabilities?.includes(CATALOG) !== false
        ? 'not-yet-known'
        : 'not-on-host'
    case 'remote-execution-host':
      return 'ssh'
    case 'project-runtime':
      return 'wsl'
    case 'runtime-capability':
    case 'client-capability':
      return 'no-chats'
    case 'custom-start-directory':
      return 'subfolder'
    case 'reused-terminal':
      return 'yes'
  }
}
