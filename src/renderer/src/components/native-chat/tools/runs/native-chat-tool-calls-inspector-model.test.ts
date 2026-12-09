import { describe, expect, it } from 'vitest'
import type {
  NativeChatToolCallBlock,
  NativeChatToolResultBlock
} from '../../../../../../shared/native-chat/native-chat-types'
import {
  buildNativeChatToolCallsInspectorEntries,
  filterNativeChatToolCallsInspectorEntries,
  nativeChatToolCallsInspectorCounts,
  resolveNativeChatToolCallsInspectorSelection,
  sortNativeChatToolCallsInspectorEntries
} from './native-chat-tool-calls-inspector-model'

function call(
  name: string,
  input: unknown,
  extra: Partial<NativeChatToolCallBlock> = {}
): NativeChatToolCallBlock {
  return { type: 'tool-call', name, input, ...extra }
}

function result(output: string, isError?: boolean): NativeChatToolResultBlock {
  return { type: 'tool-result', output, ...(isError === undefined ? {} : { isError }) }
}

const blocks = [
  call(
    'mcp__github__search_code',
    { query: 'needle' },
    {
      callId: 'a',
      mcpIdentity: { server: 'GitHub', tool: 'Search code' },
      state: 'completed',
      durationMs: 900
    }
  ),
  result('MCP-MATCH'),
  call('Bash', { command: 'pnpm test' }, { callId: 'b', state: 'completed', durationMs: 250 }),
  result('1 failed'),
  call('Read', { file_path: 'src/app.ts' }, { callId: 'c', state: 'failed' }),
  result('ENOENT', true),
  call('mcp__linear__list_issues', { limit: 5 }, { callId: 'd', state: 'running' })
]

describe('the tool calls inspector rows', () => {
  it('pairs each call with its result and keeps unrecorded durations unknown', () => {
    const entries = buildNativeChatToolCallsInspectorEntries(blocks)
    expect(entries.map((entry) => entry.id)).toEqual(['call:a', 'call:b', 'call:c', 'call:d'])
    expect(entries.map((entry) => entry.status)).toEqual([
      'completed',
      'completed',
      'failed',
      'running'
    ])
    expect(entries.map((entry) => entry.kind)).toEqual(['mcp', 'commands', 'files', 'mcp'])
    expect(entries[0]?.displayName).toBe('GitHub / Search code')
    expect(entries[1]?.outputText).toBe('1 failed')
    // A running MCP call has no reported duration, so the inspector must not show one.
    expect(entries[3]?.durationMs).toBeNull()
    expect(entries[2]?.outputIsError).toBe(true)
  })

  it('counts every filter, failed apart from the other kinds', () => {
    const entries = buildNativeChatToolCallsInspectorEntries(blocks)
    expect(nativeChatToolCallsInspectorCounts(entries)).toEqual({
      all: 4,
      failed: 1,
      mcp: 2,
      files: 1,
      commands: 1
    })
  })

  it('filters by kind and by a case-insensitive search over names and payloads', () => {
    const entries = buildNativeChatToolCallsInspectorEntries(blocks)
    expect(
      filterNativeChatToolCallsInspectorEntries(entries, 'mcp', '').map((entry) => entry.name)
    ).toEqual(['mcp__github__search_code', 'mcp__linear__list_issues'])
    expect(
      filterNativeChatToolCallsInspectorEntries(entries, 'all', 'MCP-MATCH').map(
        (entry) => entry.name
      )
    ).toEqual(['mcp__github__search_code'])
    expect(
      filterNativeChatToolCallsInspectorEntries(entries, 'failed', 'needle').map(
        (entry) => entry.name
      )
    ).toEqual([])
  })

  it('sorts by order, name, status and duration without inventing an unrecorded duration', () => {
    const entries = buildNativeChatToolCallsInspectorEntries(blocks)
    expect(
      sortNativeChatToolCallsInspectorEntries(entries, 'name', 'asc').map((entry) => entry.id)
    ).toEqual(['call:b', 'call:a', 'call:d', 'call:c'])
    expect(
      sortNativeChatToolCallsInspectorEntries(entries, 'status', 'asc').map((entry) => entry.status)
    ).toEqual(['running', 'failed', 'completed', 'completed'])
    expect(
      sortNativeChatToolCallsInspectorEntries(entries, 'status', 'asc').map((entry) => entry.id)
    ).toEqual(['call:d', 'call:c', 'call:a', 'call:b'])
    // Recorded durations sort ascending; the unrecorded one stays last in both directions.
    expect(
      sortNativeChatToolCallsInspectorEntries(entries, 'duration', 'asc').map((entry) => entry.id)
    ).toEqual(['call:b', 'call:a', 'call:c', 'call:d'])
    expect(
      sortNativeChatToolCallsInspectorEntries(entries, 'duration', 'desc').map((entry) => entry.id)
    ).toEqual(['call:a', 'call:b', 'call:c', 'call:d'])
    expect(
      sortNativeChatToolCallsInspectorEntries(entries, 'order', 'desc').map((entry) => entry.id)
    ).toEqual(['call:d', 'call:c', 'call:b', 'call:a'])
  })

  it('clears a selection that the active filter no longer draws', () => {
    const entries = buildNativeChatToolCallsInspectorEntries(blocks)
    const commands = filterNativeChatToolCallsInspectorEntries(entries, 'commands', '')
    expect(resolveNativeChatToolCallsInspectorSelection('call:b', commands)).toBe('call:b')
    expect(resolveNativeChatToolCallsInspectorSelection('call:a', commands)).toBeNull()
    expect(resolveNativeChatToolCallsInspectorSelection(null, commands)).toBeNull()
  })
})
