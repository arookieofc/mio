import { GitFork } from 'lucide-react'
import { defineFixture } from '../../../component-fixtures/component-fixture'
import {
  stubBranchLineageFeed,
  type FixtureBranchChat
} from '../../../component-fixtures/fixture-branch-lineage-feed'
import { botHostTarget } from '@/lib/bot-hosts'
import { LOCAL_EXECUTION_HOST_ID } from '../../../../../shared/execution-host/execution-host'
import type { Tab } from '../../../../../shared/workspace-layout/tab-groups/tab-types'
import { NativeChatHeldTextSessionContext } from '../markdown/native-chat-reply-reveals'
import { NativeChatForkedFromContext } from '../messages/actions/native-chat-fork-context'
import { NativeChatSessionBranchTree } from './NativeChatSessionBranchTree'

const WORKSPACE = 'repo::/fixture'
const SESSION = 'fixture-current'
const openSource = () => {}

const tab: Tab & { contentType: 'agent-session' } = {
  id: 'fixture-current-tab',
  entityId: SESSION,
  worktreeId: WORKSPACE,
  executionHostId: LOCAL_EXECUTION_HOST_ID,
  groupId: 'fixture-group',
  contentType: 'agent-session',
  agentSessionAgent: 'claude',
  label: 'Current',
  customLabel: null,
  color: null,
  sortOrder: 0,
  createdAt: 1
}

const lineageChats: readonly FixtureBranchChat[] = [
  { sessionId: 'fixture-root', name: 'Plan the meeting notes feature' },
  { sessionId: 'fixture-source', name: 'Annotate capabilities', forkedFrom: 'fixture-root' },
  { sessionId: 'fixture-sibling', name: 'Review schema migrations', forkedFrom: 'fixture-source' },
  { sessionId: SESSION, name: 'Current', forkedFrom: 'fixture-source' },
  { sessionId: 'fixture-child', name: 'Payment retry backoff', forkedFrom: SESSION },
  { sessionId: 'fixture-unnamed', name: null, forkedFrom: SESSION }
]

function treeScene(chats: readonly FixtureBranchChat[]) {
  return defineFixture({
    width: 360,
    store: {
      unifiedTabsByWorktree: { [WORKSPACE]: [tab] }
    },
    setup: () => stubBranchLineageFeed(botHostTarget(LOCAL_EXECUTION_HOST_ID), chats),
    render: () => (
      <div className="native-chat-appearance flex min-h-40 items-center justify-center bg-background p-6">
        <div className="flex items-center gap-2 text-xs text-chat-foreground-faint">
          <span>Forked from</span>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-border bg-foreground/5 px-2.5 py-1 text-xs text-chat-foreground">
            <GitFork aria-hidden className="size-3.5" />
            Annotate capabilities
          </span>
          <NativeChatHeldTextSessionContext.Provider value={SESSION}>
            <NativeChatForkedFromContext.Provider value={openSource}>
              <NativeChatSessionBranchTree sourceSessionId="fixture-source" />
            </NativeChatForkedFromContext.Provider>
          </NativeChatHeldTextSessionContext.Provider>
        </div>
      </div>
    ),
    interact: (frame) => {
      frame.querySelector<HTMLButtonElement>('button[aria-expanded]')?.click()
    }
  })
}

export const fullLineage = treeScene(lineageChats)

export const sourceMissing = treeScene([
  { sessionId: SESSION, name: 'Current', forkedFrom: 'fixture-deleted' },
  { sessionId: 'fixture-sibling', name: 'Review schema migrations', forkedFrom: 'fixture-deleted' }
])

export const singleNode = treeScene([{ sessionId: SESSION, name: 'Current' }])
