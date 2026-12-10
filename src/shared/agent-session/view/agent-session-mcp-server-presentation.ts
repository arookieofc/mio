import type {
  AgentSessionMcpServer,
  AgentSessionMcpSignIn
} from '../options/protocol/agent-session-mcp'
import type { AgentSessionMcpFailure } from './use-agent-session-mcp-panel'

export type AgentSessionMcpServerGroup = {
  /** null for an agent that reports no source; its servers show without a heading. */
  source: string | null
  servers: AgentSessionMcpServer[]
}

/** Servers Mio added from the host's list (`withMioMcpSource` on the host). */
export const MIO_MCP_SOURCE = 'mio'

/** Mio's group comes first; the others keep the order the agent listed their first server in. */
export function groupAgentSessionMcpServers(
  servers: readonly AgentSessionMcpServer[]
): AgentSessionMcpServerGroup[] {
  const groups = new Map<string | null, AgentSessionMcpServerGroup>()
  for (const server of servers) {
    const group = groups.get(server.source)
    if (group) {
      group.servers.push(server)
    } else {
      groups.set(server.source, { source: server.source, servers: [server] })
    }
  }
  const mio = groups.get(MIO_MCP_SOURCE)
  return mio
    ? [mio, ...[...groups.values()].filter((group) => group !== mio)]
    : [...groups.values()]
}

/** The status a row's dot and the tray's counts show: one Mio removed is neither failing nor
 *  waiting for a sign-in, only gone after the next message. */
export function agentSessionMcpShownStatus(
  server: AgentSessionMcpServer
): AgentSessionMcpServer['status'] {
  return server.mioChange === 'removed' ? 'not-started' : server.status
}

const CLAUDE_AI_PREFIX = 'claude.ai '

/** claude.ai connectors already sit under a claude.ai heading. */
export function agentSessionMcpServerDisplayName(server: AgentSessionMcpServer): string {
  return server.source === 'claudeai' &&
    server.name.startsWith(CLAUDE_AI_PREFIX) &&
    server.name.length > CLAUDE_AI_PREFIX.length
    ? server.name.slice(CLAUDE_AI_PREFIX.length)
    : server.name
}

export type AgentSessionMcpSummaryPart = { text: string; attention: boolean }

/** An in-progress sign-in takes the place of counts in the tray. */
export function agentSessionMcpTraySummary(
  servers: readonly AgentSessionMcpServer[],
  signIn: AgentSessionMcpSignIn | null,
  words: {
    signingIn: (name: string) => string
    connected: (count: number) => string
    needsAuth: (count: number) => string
    failed: (count: number) => string
  }
): AgentSessionMcpSummaryPart[] {
  if (signIn) {
    const server = servers.find((entry) => entry.name === signIn.server)
    const name = server ? agentSessionMcpServerDisplayName(server) : signIn.server
    return [{ text: words.signingIn(name), attention: false }]
  }
  const count = (status: AgentSessionMcpServer['status']): number =>
    servers.filter((server) => agentSessionMcpShownStatus(server) === status).length
  const parts = [
    [count('connected'), words.connected, false],
    [count('needs-auth'), words.needsAuth, true],
    [count('failed'), words.failed, false]
  ] as const
  return parts.flatMap(([total, format, attention]) =>
    total > 0 ? [{ text: format(total), attention }] : []
  )
}

export type AgentSessionMcpRowFailure =
  | { kind: 'signInUnfinished' }
  /** A reconnect left it failing for the reason its status line already gives. */
  | { kind: 'stillFailing' }
  | { kind: 'message'; message: string | null }

/** What a row shows for its last refused action, if anything. */
export function agentSessionMcpRowFailure(
  server: AgentSessionMcpServer,
  failure: AgentSessionMcpFailure | null,
  signIn: AgentSessionMcpSignIn | null
): AgentSessionMcpRowFailure | null {
  if (failure?.server !== server.name) {
    return null
  }
  // The provider refuses a reconnect until its own site finishes the sign-in.
  if (signIn?.server === server.name && signIn.finish === 'external') {
    return { kind: 'signInUnfinished' }
  }
  if (failure.stillFailing) {
    // A server that recovered since says nothing; one failing for a new reason shows it.
    if (agentSessionMcpShownStatus(server) !== 'failed') {
      return null
    }
    if (failure.message === null || failure.message === server.error) {
      return { kind: 'stillFailing' }
    }
  }
  // The status line already says why the server failed.
  return failure.message !== null && failure.message === server.error
    ? null
    : { kind: 'message', message: failure.message }
}

/** The ids of an at-rest chat's Mio servers its client can check before the agent starts, as
 *  one key (empty when there are none). */
export function uncheckedMioMcpServerIds(servers: readonly AgentSessionMcpServer[]): string {
  return servers
    .flatMap((server) => (server.mio && server.status === 'not-started' ? [server.mio.id] : []))
    .sort()
    .join(',')
}

/** Names one problems check, so cancelling it leaves the window's other checks running. */
export function newMcpProblemsRequestId(): string {
  return `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`
}

/** Mio's check of its host list (`mcpServers.problems`, by server id) on an at-rest chat's rows.
 *  The check signs in as Claude Code or Codex, so only their chats take its sign-in verdict. */
export function withMioMcpProblems(
  servers: readonly AgentSessionMcpServer[],
  problems: Readonly<Record<string, { kind: 'sign-in' | 'failed' | 'unconfirmed' }>>,
  agent: string
): readonly AgentSessionMcpServer[] {
  if (Object.keys(problems).length === 0) {
    return servers
  }
  return servers.map((server) => {
    const problem = server.mio && server.status === 'not-started' && problems[server.mio.id]
    // Mio's own sign-in state is the truth for a server it signs in to, as in its settings.
    const notTheirs = server.mio?.signsIn || (agent !== 'claude' && agent !== 'codex')
    return !problem || problem.kind === 'unconfirmed' || (problem.kind === 'sign-in' && notTheirs)
      ? server
      : { ...server, status: problem.kind === 'sign-in' ? 'needs-auth' : 'failed' }
  })
}
