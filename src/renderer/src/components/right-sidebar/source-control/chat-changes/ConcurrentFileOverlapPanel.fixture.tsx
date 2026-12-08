import { defineFixture } from '../../../../component-fixtures/component-fixture'
import { ConcurrentFileOverlapPanel } from './ConcurrentFileOverlapPanel'
import type { ConcurrentFileOverlapSummary } from './concurrent-file-overlap-model'

function touch(tabId: string, added: number, removed: number) {
  return {
    tabId,
    sessionId: tabId,
    latestTurnKey: 'turn-2',
    turnCount: 2,
    added,
    removed,
    timestamp: 1,
    target: { messageId: `${tabId}-edit`, editKey: 'edit', fileIndex: 0 }
  }
}

const summary: ConcurrentFileOverlapSummary = {
  chatCount: 3,
  files: [
    {
      canonicalPath: 'src/renderer/session-state.ts',
      displayPath: 'src/renderer/session-state.ts',
      currentTabFile: touch('current', 42, 18),
      peerTouches: [touch('retry', 25, 7), touch('sync', 16, 3)]
    },
    {
      canonicalPath: 'src/shared/runtime/workspace.ts',
      displayPath: 'src/shared/runtime/workspace.ts',
      currentTabFile: touch('current', 12, 2),
      peerTouches: [touch('sync', 6, 1)]
    }
  ]
}
const titles: Record<string, string> = {
  retry: 'Fix reconnect retry',
  sync: 'Sync workspace state'
}
const getChatTitle = (tabId: string): string | null => titles[tabId] ?? null

export const multiSessionOverlap = defineFixture({
  width: 320,
  render: () => (
    <ConcurrentFileOverlapPanel summary={summary} getChatTitle={getChatTitle} defaultOpen />
  )
})

export const collapsedSummary = defineFixture({
  width: 270,
  render: () => <ConcurrentFileOverlapPanel summary={summary} getChatTitle={getChatTitle} />
})

export const empty = defineFixture({
  width: 270,
  render: () => (
    <div className="min-h-8">
      <ConcurrentFileOverlapPanel
        summary={{ files: [], chatCount: 0 }}
        getChatTitle={getChatTitle}
      />
    </div>
  )
})
