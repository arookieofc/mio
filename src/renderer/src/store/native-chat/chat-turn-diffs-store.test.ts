import { expect, it } from 'vitest'
import {
  clearChatTurnDiffsForTab,
  clearChatTurnDiffsForWorktree,
  getChatTurnDiffRecord,
  getLastFocusedChatTabId,
  publishChatTurnDiffs,
  rememberFocusedChatTab
} from './chat-turn-diffs-store'
import { nativeChatTurnDiffs } from '../../../../shared/native-chat/tools/native-chat-turn-diffs'

it('keeps folder and Git session lifetimes independent across clear, replacement and retirement', () => {
  const turnDiffs = nativeChatTurnDiffs(
    [
      {
        id: 'edit',
        role: 'assistant',
        source: 'transcript',
        timestamp: 4,
        blocks: [
          {
            type: 'tool-call',
            name: 'Write',
            state: 'completed',
            input: { file_path: 'src/a.ts', content: 'ok' }
          }
        ]
      }
    ],
    ['t1']
  )
  const source = {
    sessionId: 'session-1',
    worktreeId: 'git',
    tabId: 'one',
    fileLinkContext: null,
    turnMetaByKey: new Map(),
    latestTurnKey: 't1',
    turnDiffs
  }
  publishChatTurnDiffs(source)
  publishChatTurnDiffs({ ...source, worktreeId: 'folder:two', tabId: 'two' })
  rememberFocusedChatTab('folder:two', 'two')
  expect(getChatTurnDiffRecord('two')?.sessionSummary.fileCount).toBe(1)
  publishChatTurnDiffs({ ...source, turnDiffs: new Map() })
  expect(getChatTurnDiffRecord('one')).toBeNull()
  publishChatTurnDiffs({ ...source, sessionId: 'replacement' })
  expect(getChatTurnDiffRecord('one')?.sessionId).toBe('replacement')
  clearChatTurnDiffsForTab('two')
  expect(getChatTurnDiffRecord('two')).toBeNull()
  expect(getLastFocusedChatTabId('folder:two')).toBeNull()
  expect(getChatTurnDiffRecord('one')?.turnOrder).toEqual(['t1'])
  clearChatTurnDiffsForWorktree('git')
  expect(getChatTurnDiffRecord('one')).toBeNull()
})
