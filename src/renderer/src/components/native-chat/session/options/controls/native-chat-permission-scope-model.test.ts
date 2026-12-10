import { expect, it } from 'vitest'
import { nativeChatPermissionScope } from './native-chat-permission-scope-model'

function outcomes(scope: ReturnType<typeof nativeChatPermissionScope>): string[] {
  return scope.rows.map((row) => `${row.category}:${row.outcome}`)
}

it.each([
  ['ask', ['reads:auto', 'edits:ask', 'shell:ask', 'external:host-policy']],
  ['accept-edits', ['reads:auto', 'edits:auto', 'shell:ask', 'external:host-policy']],
  ['auto', ['reads:auto', 'edits:review', 'shell:review', 'external:host-policy']],
  ['full-access', ['reads:auto', 'edits:auto', 'shell:auto', 'external:host-policy']]
] as const)('maps %s to the capabilities its host descriptor declares', (mode, expected) => {
  const scope = nativeChatPermissionScope({ mode, agent: 'claude' })
  expect(scope.source).toBe('mode')
  expect(scope.namedMode).toBe(mode)
  expect(outcomes(scope)).toEqual(expected)
})

it('keeps external tools on host policy where no mode grants them', () => {
  const scope = nativeChatPermissionScope({ mode: 'full-access', agent: 'codex' })
  expect(scope.rows.find((row) => row.category === 'external')).toEqual({
    category: 'external',
    outcome: 'host-policy',
    detail: 'mcp-access'
  })
})

it('reads the agent-settings mode only from a report Mio can name', () => {
  expect(
    nativeChatPermissionScope({ mode: 'own', reported: 'accept-edits', agent: 'claude' })
  ).toMatchObject({ source: 'agent-settings', namedMode: 'accept-edits' })
})

it.each([
  { mode: 'own', reported: undefined },
  { mode: 'own', reported: 'plan' },
  { mode: 'own', reported: 'something-newer' },
  { mode: undefined, reported: undefined },
  { mode: 'not-a-mode', reported: 'accept-edits' }
])('never guesses a fine scope for $mode/$reported', (input) => {
  const scope = nativeChatPermissionScope({ ...input, agent: 'claude' })
  expect(scope.source).toBe('unknown')
  expect(scope.namedMode).toBeUndefined()
  expect(scope.rows).toHaveLength(4)
  expect(scope.rows.every((row) => row.outcome === 'host-policy')).toBe(true)
})

it('says file commands stay approved only where the mode states it', () => {
  const claude = nativeChatPermissionScope({ mode: 'accept-edits', agent: 'claude' })
  expect(claude.rows.find((row) => row.category === 'shell')?.detail).toBe('file-commands')
  const antigravity = nativeChatPermissionScope({ mode: 'accept-edits', agent: 'antigravity' })
  expect(antigravity.rows.find((row) => row.category === 'shell')).toEqual({
    category: 'shell',
    outcome: 'ask'
  })
})
