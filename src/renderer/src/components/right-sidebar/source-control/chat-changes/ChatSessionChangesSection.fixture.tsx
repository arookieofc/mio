import { useAppStore } from '@/store'
import { makeFolderWorkspace } from '@/store/folder-workspaces/folder-workspace.test-fixture'
import { defineFixture } from '../../../../component-fixtures/component-fixture'
import { nativeChatTurnDiffs } from '../../../../../../shared/native-chat/tools/native-chat-turn-diffs'
import { publishChatTurnDiffs } from '@/store/native-chat/chat-turn-diffs-store'
import { ChatSessionChangesSection } from './ChatSessionChangesSection'

function changes(width: number) {
  return defineFixture({
    width: width + 32,
    store: {
      activeWorktreeId: 'folder:workspace',
      activeWorkspaceKey: 'folder:workspace',
      folderWorkspaces: [makeFolderWorkspace({ id: 'workspace', folderPath: '/workspace' })],
      unifiedTabsByWorktree: {
        'folder:workspace': [
          {
            id: 'chat',
            entityId: 'session',
            groupId: 'group',
            worktreeId: 'folder:workspace',
            contentType: 'agent-session',
            agentSessionAgent: 'codex',
            label: 'Session tracking',
            customLabel: null,
            color: null,
            sortOrder: 0,
            createdAt: 1
          }
        ]
      },
      groupsByWorktree: {
        'folder:workspace': [
          { id: 'group', worktreeId: 'folder:workspace', activeTabId: 'chat', tabOrder: ['chat'] }
        ]
      }
    },
    setup: () => {
      window.api.fs.stat = async () => ({ isDirectory: false, size: 32, mtime: 1 })
      const turnDiffs = nativeChatTurnDiffs(
        [
          {
            id: 'edit',
            role: 'assistant',
            timestamp: 1,
            source: 'transcript',
            blocks: [
              {
                type: 'tool-call',
                name: 'Edit',
                state: 'completed',
                input: {
                  file_path: '/workspace/src/services/session-tracker.ts',
                  old_string: 'return false',
                  new_string: 'return true'
                }
              }
            ]
          }
        ],
        ['first']
      )
      publishChatTurnDiffs({
        tabId: 'chat',
        sessionId: 'session',
        worktreeId: 'folder:workspace',
        fileLinkContext: {
          worktreeId: 'folder:workspace',
          worktreePath: '/workspace',
          sourceTabId: 'chat',
          runtimeEnvironmentId: null
        },
        turnDiffs,
        latestTurnKey: 'first',
        turnMetaByKey: new Map([
          ['first', { turnKey: 'first', turnNumber: 1, promptPreview: 'Update session tracking' }]
        ])
      })
    },
    render: () => (
      <ChatSessionChangesSection
        worktreeId="folder:workspace"
        worktreePath="/workspace"
        showInlineFilter
      />
    ),
    interact: async (frame) => {
      const row = frame.querySelector<HTMLButtonElement>('[data-chat-change-path] button')
      if (!row || frame.querySelector('[data-testid="chat-change-diff-lines"]')) {
        throw new Error('Expected collapsed file')
      }
      const action = frame.querySelectorAll<HTMLButtonElement>('[data-chat-change-path] button')[1]
      action?.click()
      for (
        let i = 0;
        i < 30 &&
        !useAppStore
          .getState()
          .openFiles.some((file) => file.filePath.endsWith('session-tracker.ts'));
        i++
      ) {
        await new Promise<void>((resolve) => requestAnimationFrame(() => resolve()))
      }
      if (
        !useAppStore
          .getState()
          .openFiles.some((file) => file.filePath.endsWith('session-tracker.ts')) ||
        !frame.textContent?.includes('Session tracking')
      ) {
        throw new Error('Editor open or source chat retention failed')
      }

      row.click()
    }
  })
}
export const narrow = changes(220)
export const medium = changes(280)
export const wide = changes(400)
