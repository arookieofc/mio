import {
  isAgentChatPermissionMode,
  type AgentChatPermissionMode
} from '../../../../../../../shared/agent-launch/permissions/agent-chat-permission-mode'

export type NativeChatPermissionScopeCategory = 'reads' | 'edits' | 'shell' | 'external'

/** How a capability behaves under the shown mode: no descriptor finer than this is rendered. */
export type NativeChatPermissionScopeOutcome = 'auto' | 'ask' | 'review' | 'host-policy'

/** A qualifier the mode's own descriptor states; absent means the outcome is the whole story. */
export type NativeChatPermissionScopeDetail = 'file-commands' | 'mcp-access'

export type NativeChatPermissionScopeRow = {
  category: NativeChatPermissionScopeCategory
  outcome: NativeChatPermissionScopeOutcome
  detail?: NativeChatPermissionScopeDetail
}

export type NativeChatPermissionScope = {
  /** Where the rows come from: the picked mode, the agent's own settings, or no declared mode. */
  source: 'mode' | 'agent-settings' | 'unknown'
  /** The mode the rows describe; absent when no host mode is named. */
  namedMode?: AgentChatPermissionMode
  rows: readonly NativeChatPermissionScopeRow[]
}

const HOST_POLICY_SCOPE: readonly NativeChatPermissionScopeRow[] = [
  { category: 'reads', outcome: 'host-policy' },
  { category: 'edits', outcome: 'host-policy' },
  { category: 'shell', outcome: 'host-policy' },
  { category: 'external', outcome: 'host-policy' }
]

const MCP_KEEPS_ITS_ACCESS: NativeChatPermissionScopeRow = {
  category: 'external',
  outcome: 'host-policy',
  detail: 'mcp-access'
}

function modeScope(
  mode: AgentChatPermissionMode,
  agent: string | null | undefined
): NativeChatPermissionScopeRow[] {
  switch (mode) {
    case 'ask':
      return [
        { category: 'reads', outcome: 'auto' },
        { category: 'edits', outcome: 'ask' },
        { category: 'shell', outcome: 'ask' },
        MCP_KEEPS_ITS_ACCESS
      ]
    case 'accept-edits':
      return [
        { category: 'reads', outcome: 'auto' },
        { category: 'edits', outcome: 'auto' },
        // Antigravity approves edits only; the other agents also approve file commands.
        agent === 'antigravity'
          ? { category: 'shell', outcome: 'ask' }
          : { category: 'shell', outcome: 'ask', detail: 'file-commands' },
        MCP_KEEPS_ITS_ACCESS
      ]
    case 'auto':
      return [
        { category: 'reads', outcome: 'auto' },
        { category: 'edits', outcome: 'review' },
        { category: 'shell', outcome: 'review' },
        MCP_KEEPS_ITS_ACCESS
      ]
    case 'full-access':
      return [
        { category: 'reads', outcome: 'auto' },
        { category: 'edits', outcome: 'auto' },
        { category: 'shell', outcome: 'auto' },
        MCP_KEEPS_ITS_ACCESS
      ]
  }
}

/**
 * The capabilities a host mode declares. Host descriptors carry no finer scope than the mode's
 * description, so anything they do not state stays `host-policy` rather than being guessed.
 */
export function nativeChatPermissionScope(input: {
  /** The session option's current value; `own` delegates to the agent's settings. */
  mode: string | undefined
  /** The mode the agent reports while `mode` is own. */
  reported?: string
  agent?: string | null
}): NativeChatPermissionScope {
  const { mode, reported, agent } = input
  if (isAgentChatPermissionMode(mode)) {
    return { source: 'mode', namedMode: mode, rows: modeScope(mode, agent) }
  }
  if (mode === 'own' && isAgentChatPermissionMode(reported)) {
    return {
      source: 'agent-settings',
      namedMode: reported,
      rows: modeScope(reported, agent)
    }
  }
  // Own with an unnamed or plan report, and no mode at all, have no declared capability scope.
  return { source: 'unknown', rows: HOST_POLICY_SCOPE }
}
