// @vitest-environment happy-dom
import { renderHook } from '@testing-library/react'
import { expect, it } from 'vitest'
import type { NativeChatMessage } from '../../../../../../shared/native-chat/native-chat-types'
import type { NativeChatTurnRows } from '../../conversation/slots/use-native-chat-turn-membership'
import {
  getChatTurnDiffRecord,
  clearChatTurnDiffsForTab
} from '@/store/native-chat/chat-turn-diffs-store'
import { useChatDiffSource } from './use-chat-diff-source'
import { useNativeChatTurnDiffs, usePublishNativeChatTurnDiffs } from './use-native-chat-turn-diffs'

const NO_SUBAGENT_ROWS = [] as const

const message = (id: string, text: string): NativeChatMessage => ({
  id,
  role: 'assistant',
  blocks: [{ type: 'text', text }],
  timestamp: 1,
  source: 'transcript'
})

// Perf contract: a live window that only grows a reply's text rebuilds no turn diff totals,
// which visit every loaded message.
it('keeps its totals while only a reply streams, and rebuilds them when the rows change', () => {
  const structure = [message('a', 'Done.'), message('b', 'The reply so far')]
  structure[0]!.blocks = [
    {
      type: 'tool-call',
      name: 'Edit',
      state: 'completed',
      input: { file_path: 'a.ts', old_string: 'old', new_string: 'new' }
    }
  ]
  const turnKeys = ['turn-1', 'turn-2']
  const window = (text: string): NativeChatTurnRows => ({
    messages: [structure[0]!, message('b', text)],
    structureMessages: structure,
    turnKeys,
    liveTurnKey: 'turn-2'
  })
  const { result, rerender } = renderHook(
    ({ turns }) => useNativeChatTurnDiffs(turns, NO_SUBAGENT_ROWS),
    {
      initialProps: { turns: window('The reply so far') }
    }
  )
  const totals = result.current
  for (let step = 0; step < 50; step++) {
    rerender({ turns: window(`The reply so far${' and more'.repeat(step)}`) })
  }
  expect(result.current).toBe(totals)

  const previous = totals.turnDiffs.get('turn-1')
  expect(previous?.files[0]?.path).toBe('a.ts')
  const saved = [
    { ...structure[0]! },
    structure[1]!,
    { ...message('c', ''), blocks: structure[0]!.blocks }
  ]
  rerender({
    turns: {
      messages: saved,
      structureMessages: saved,
      turnKeys: [...turnKeys, 'turn-2'],
      liveTurnKey: 'turn-2'
    }
  })
  expect(result.current.turnDiffs.get('turn-2')?.added).toBe(1)
  expect(result.current.turnDiffs.get('turn-1')).toBe(previous)
})

it('replaces the published snapshot on rewind and releases the record on clear and tab retirement', () => {
  const edited: NativeChatMessage = {
    ...message('edit', ''),
    blocks: [
      {
        type: 'tool-call',
        name: 'Write',
        state: 'completed',
        input: { file_path: 'first.ts', content: '1' }
      }
    ]
  }
  const turns: NativeChatTurnRows = { messages: [edited], turnKeys: ['one'], liveTurnKey: 'one' }
  const tab = 'lifecycle-chat'
  const initialProps: { epoch: string; rows: NativeChatTurnRows | null } = {
    epoch: '1',
    rows: turns
  }
  const { rerender, unmount } = renderHook(
    ({ epoch, rows }: { epoch: string; rows: NativeChatTurnRows | null }) => {
      const source = useChatDiffSource(tab, 'session', null, 'folder:work', epoch, true, !rows)
      usePublishNativeChatTurnDiffs(source, rows, NO_SUBAGENT_ROWS, rows?.liveTurnKey ?? null)
    },
    { initialProps }
  )
  expect(getChatTurnDiffRecord(tab)?.turnOrder).toEqual(['one'])
  rerender({
    epoch: '2',
    rows: { ...turns, turnKeys: ['replacement'], liveTurnKey: 'replacement' }
  })
  expect(getChatTurnDiffRecord(tab)?.turnOrder).toEqual(['replacement'])
  rerender({ epoch: '3', rows: null })
  expect(getChatTurnDiffRecord(tab)).toBeNull()
  rerender({ epoch: '3', rows: turns })
  unmount()
  clearChatTurnDiffsForTab(tab)
  expect(getChatTurnDiffRecord(tab)).toBeNull()
})
