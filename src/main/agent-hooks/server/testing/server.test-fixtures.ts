import './memory-agent-identity-store.test-fixture'
import { makePaneKey } from '../../../../shared/workspace-layout/stable-pane-id'
import type { AgentHookServer } from '../agent-hook-server'

export const LEAF_1 = '11111111-1111-4111-8111-111111111111'
export const LEAF_2 = '22222222-2222-4222-8222-222222222222'
export const PANE = makePaneKey('tab-1', LEAF_1)
export const GOOD_PANE = makePaneKey('tab-good', LEAF_2)
export type Body = {
  paneKey: string
  launchToken?: string
  tabId?: string
  worktreeId?: string
  hookEventName?: string
  env?: string
  version?: string
  agentProcess?: string
  tmuxPane?: string
  payload: Record<string, unknown>
}

export function buildBody(payload: Record<string, unknown>, overrides: Partial<Body> = {}): Body {
  return {
    paneKey: PANE,
    tabId: 'tab-1',
    worktreeId: 'wt-1',
    env: 'production',
    payload,
    ...overrides
  }
}

// Stay within the seven-day hydration limit without racing now.
export function recentTs(offsetMs = 0): number {
  return Date.now() - 60 * 60 * 1000 + offsetMs
}

export async function postHookEvent(
  server: AgentHookServer,
  body: Body,
  path: string = '/hook/claude'
): Promise<Response> {
  const env = server.buildPtyEnv()
  return fetch(`http://127.0.0.1:${env.MIO_AGENT_HOOK_PORT}${path}`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      // Fake-time advances must not expire a pooled socket before the next hook.
      Connection: 'close',
      'X-Mio-Agent-Hook-Token': env.MIO_AGENT_HOOK_TOKEN
    },
    body: JSON.stringify(body)
  })
}
