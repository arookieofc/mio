import { describe, expect, it } from 'vitest'
import type {
  NativeChatToolCallBlock,
  NativeChatToolResultBlock
} from '../../../../../../shared/native-chat/native-chat-types'
import {
  buildNativeChatToolCallsInspectorEntries,
  type NativeChatToolCallsInspectorEntry
} from './native-chat-tool-calls-inspector-model'
import {
  buildNativeChatToolActivityMatrix,
  filterNativeChatToolActivityEntries
} from './native-chat-tool-activity-model'

function call(name: string, extra: Partial<NativeChatToolCallBlock> = {}): NativeChatToolCallBlock {
  return { type: 'tool-call', name, input: {}, ...extra }
}

function result(output: string, isError = false): NativeChatToolResultBlock {
  return { type: 'tool-result', output, ...(isError ? { isError: true } : {}) }
}

function entriesOf(blocks: Parameters<typeof buildNativeChatToolCallsInspectorEntries>[0]) {
  return buildNativeChatToolCallsInspectorEntries(blocks)
}

describe('tool activity matrix', () => {
  it('counts every real kind and outcome once, with independent row and column totals', () => {
    const entries = entriesOf([
      call('mcp__github__search_code', {
        callId: 'a',
        mcpIdentity: { server: 'GitHub', tool: 'Search code' },
        state: 'completed'
      }),
      result('ok'),
      call('Bash', { callId: 'b', state: 'failed' }),
      result('boom', true),
      call('Read', { callId: 'c', state: 'failed', endedAs: 'interrupted' }),
      call('mcp__linear__list_issues', { callId: 'd', state: 'running' }),
      call('SomeOtherTool', { callId: 'e' })
    ])

    const matrix = buildNativeChatToolActivityMatrix(entries)

    expect(matrix.total).toBe(5)
    expect(matrix.kindTotals).toEqual({ mcp: 2, files: 1, commands: 1, other: 1 })
    expect(matrix.outcomeTotals).toEqual({
      running: 1,
      completed: 1,
      failed: 1,
      interrupted: 1,
      unknown: 1
    })
    expect(
      matrix.cells.find((cell) => cell.kind === 'mcp' && cell.outcome === 'completed')
    ).toEqual({ kind: 'mcp', outcome: 'completed', count: 1 })
    expect(matrix.cells.find((cell) => cell.kind === 'mcp' && cell.outcome === 'running')).toEqual({
      kind: 'mcp',
      outcome: 'running',
      count: 1
    })
    expect(matrix.maxCell).toBe(1)
    expect(matrix.cells).toHaveLength(20)
  })

  it('buckets calls by their reported order and folds overflow into the last bucket', () => {
    const entries: NativeChatToolCallsInspectorEntry[] = Array.from({ length: 18 }, (_, index) => ({
      id: `call:${index}`,
      order: index,
      name: 'Read',
      displayName: 'Read',
      kind: 'files',
      status: index === 4 ? 'failed' : index === 9 ? 'running' : 'completed',
      durationMs: null,
      inputText: '',
      copyInput: '',
      outputText: null,
      copyOutput: null,
      outputIsError: false,
      attempt: null
    }))

    const matrix = buildNativeChatToolActivityMatrix(entries)

    expect(matrix.buckets).toHaveLength(8)
    expect(matrix.buckets.map((bucket) => bucket.count)).toEqual([3, 2, 2, 2, 3, 2, 2, 2])
    expect(matrix.buckets[1]).toMatchObject({ count: 2, failed: 1, firstOrder: 3, lastOrder: 4 })
    expect(matrix.buckets[4]).toMatchObject({ count: 3, running: 1, firstOrder: 9, lastOrder: 11 })
    expect(matrix.buckets.at(-1)).toMatchObject({ count: 2, firstOrder: 16, lastOrder: 17 })
    expect(matrix.maxBucket).toBe(3)
  })

  it('filters a kind/outcome intersection and preserves caller order', () => {
    const entries = entriesOf([
      call('Bash', { callId: 'a', state: 'failed' }),
      result('boom', true),
      call('Read', { callId: 'b', state: 'completed' }),
      result('ok'),
      call('Grep', { callId: 'c', state: 'failed' }),
      result('none', true)
    ])

    expect(
      filterNativeChatToolActivityEntries(entries, { kind: 'commands', outcome: 'failed' }).map(
        (entry) => entry.name
      )
    ).toEqual(['Bash'])
    expect(
      filterNativeChatToolActivityEntries(entries, { kind: null, outcome: 'failed' }).map(
        (entry) => entry.kind
      )
    ).toEqual(['commands', 'other'])
    expect(
      filterNativeChatToolActivityEntries(entries, { kind: 'files', outcome: null }).map(
        (entry) => entry.name
      )
    ).toEqual(['Read'])
    expect(filterNativeChatToolActivityEntries(entries, null)).toEqual(entries)
  })
})
