import { expect, it } from 'vitest'
import { nativeChatTurnDiffs } from '../../../../../../shared/native-chat/tools/native-chat-turn-diffs'
import { computeSessionSummary } from '@/store/native-chat/chat-turn-diffs-summary'
import type { ChatTurnDiffSessionRecord } from '@/store/native-chat/chat-turn-diffs-store'
import { buildChatDiffTimeline, resolveChatDiffTimelineTurnKey } from './chat-diff-timeline-model'

function editMessage(id: string, filePath: string, oldString: string, newString: string) {
  return {
    id,
    role: 'assistant' as const,
    source: 'transcript' as const,
    timestamp: 1,
    blocks: [
      {
        type: 'tool-call' as const,
        name: 'Edit',
        state: 'completed' as const,
        input: { file_path: filePath, old_string: oldString, new_string: newString }
      }
    ]
  }
}

function recordOf(
  turns: readonly { key: string; filePath: string; oldString: string; newString: string }[],
  fileLinkContext: ChatTurnDiffSessionRecord['fileLinkContext'] = null
): ChatTurnDiffSessionRecord {
  const turnDiffs = nativeChatTurnDiffs(
    turns.map((turn) => editMessage(turn.key, turn.filePath, turn.oldString, turn.newString)),
    turns.map((turn) => turn.key)
  )
  const turnOrder = [...turnDiffs.keys()]
  return {
    tabId: 'chat',
    sessionId: 'session',
    worktreeId: 'workspace',
    fileLinkContext,
    turnOrder,
    turnMetaByKey: new Map(
      turnOrder.map((key, index) => [key, { turnKey: key, turnNumber: index + 1 }])
    ),
    turnDiffs,
    sessionSummary: computeSessionSummary(turnDiffs, fileLinkContext),
    latestTurnKey: turnOrder.at(-1) ?? null,
    revision: 1
  }
}

it('accumulates churn per turn while aggregating repeated edits to one file', () => {
  const record = recordOf([
    { key: 't1', filePath: '/repo/src/a.ts', oldString: 'one', newString: 'two' },
    { key: 't2', filePath: '/repo/src/a.ts', oldString: 'two', newString: 'three' }
  ])

  const timeline = buildChatDiffTimeline(record, '', '/repo')

  expect(timeline.steps.map((step) => [step.cumulativeAdded, step.cumulativeRemoved])).toEqual([
    [1, 1],
    [2, 2]
  ])
  expect(timeline.totalAdded).toBe(2)
  expect(timeline.totalRemoved).toBe(2)
  expect(timeline.fileChurn).toHaveLength(1)
  expect(timeline.fileChurn[0]).toMatchObject({
    relativePath: 'src/a.ts',
    added: 2,
    removed: 2,
    turnCount: 2,
    proportion: 1
  })
})

it('drops turns whose files all miss the filter and rescales file bars', () => {
  const record = recordOf([
    { key: 't1', filePath: '/repo/src/a.ts', oldString: 'one', newString: 'two' },
    { key: 't2', filePath: '/repo/src/b.ts', oldString: 'one', newString: 'two' }
  ])

  const timeline = buildChatDiffTimeline(record, 'a.ts', '/repo')

  expect(timeline.steps.map((step) => step.turnKey)).toEqual(['t1'])
  expect(timeline.steps[0]?.cumulativeAdded).toBe(1)
  expect(timeline.fileChurn.map((file) => file.relativePath)).toEqual(['src/a.ts'])
  expect(timeline.fileChurn[0]?.proportion).toBe(1)
})

it('falls back safely when the selection is empty or stale', () => {
  const record = recordOf([
    { key: 't1', filePath: '/repo/src/a.ts', oldString: 'one', newString: 'two' }
  ])
  const timeline = buildChatDiffTimeline(record, '', '/repo')

  expect(resolveChatDiffTimelineTurnKey(timeline.steps, 'missing')).toBe('t1')
  expect(resolveChatDiffTimelineTurnKey(timeline.steps, null)).toBe('t1')
  expect(resolveChatDiffTimelineTurnKey([], 't1')).toBeNull()
  expect(buildChatDiffTimeline({ ...record, turnOrder: [] }, '', '/repo').steps).toEqual([])
})
