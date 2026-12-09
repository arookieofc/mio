import { defineFixture } from '../../../../component-fixtures/component-fixture'
import type { Worktree } from '../../../../../../shared/worktree/types'
import { useAppStore } from '@/store'
import { FIXTURE_REPO, makeWorktree, seedWorkspaces } from '../../worktree-card-slot-fixture-seeds'
import { WORKSPACE_CARD_PINNED_STORAGE_KEY } from './workspace-kanban-card-details'
import WorkspaceKanbanCard from './WorkspaceKanbanCard'

/** Three uncommitted files, so the summary verifies a real changed-file count rather than "no changes". */
function seedChangedFiles(worktreeId: string): void {
  useAppStore.setState((state) => ({
    gitStatusByWorktree: {
      ...state.gitStatusByWorktree,
      [worktreeId]: [
        {
          path: 'src/agent/rollup.ts',
          status: 'modified',
          area: 'unstaged',
          added: 12,
          removed: 4
        },
        { path: 'src/board/card.tsx', status: 'modified', area: 'unstaged', added: 8, removed: 2 },
        { path: 'src/i18n/en.json', status: 'modified', area: 'staged', added: 3, removed: 1 }
      ]
    }
  }))
}

const now = Date.now()
const worktree: Worktree = {
  ...makeWorktree(
    {
      id: 'board-card',
      name: 'agent-runtime-v2.4',
      pr: { number: 4218, state: 'open' },
      agents: [
        {
          agentType: 'claude-code',
          state: 'working',
          minutesAgo: 2,
          prompt: 'Validate schema and rollback safety',
          unread: true
        },
        {
          agentType: 'codex',
          state: 'blocked',
          minutesAgo: 6,
          prompt: 'Waiting on the migration plan'
        },
        {
          agentType: 'gemini',
          state: 'done',
          minutesAgo: 12,
          prompt: 'Contrast and ARIA audit',
          failed: true
        }
      ]
    },
    now
  ),
  linkedPR: 4218
}
const folderWorktree = makeWorktree(
  { id: 'folder:release-notes', name: 'release-notes', agents: [] },
  now
)

function Card({ workspace }: { workspace: typeof worktree }) {
  return (
    <WorkspaceKanbanCard
      worktree={workspace}
      laneIndex={0}
      repo={FIXTURE_REPO}
      isActive={false}
      isSelected={false}
      onActivate={() => {}}
      onSelectionGesture={() => false}
      onContextMenuSelect={() => []}
    />
  )
}

const withAgents = defineFixture({
  width: 320,
  setup: () => {
    window.localStorage.removeItem(WORKSPACE_CARD_PINNED_STORAGE_KEY)
    seedWorkspaces(
      [
        {
          id: 'board-card',
          name: 'agent-runtime-v2.4',
          pr: { number: 4218, state: 'open' },
          agents: [
            {
              agentType: 'claude-code',
              state: 'working',
              minutesAgo: 2,
              prompt: 'Validate schema and rollback safety',
              unread: true
            },
            {
              agentType: 'codex',
              state: 'blocked',
              minutesAgo: 6,
              prompt: 'Waiting on the migration plan'
            },
            {
              agentType: 'gemini',
              state: 'done',
              minutesAgo: 12,
              prompt: 'Contrast and ARIA audit',
              failed: true
            }
          ]
        }
      ],
      now
    )
    seedChangedFiles('board-card')
  },
  render: () => <Card workspace={worktree} />
})

const pinned = defineFixture({
  width: 320,
  setup: () => {
    window.localStorage.setItem(WORKSPACE_CARD_PINNED_STORAGE_KEY, 'true')
    // Remounting in the fixture keeps the read-at-mount pin state; setup runs before render.
    seedWorkspaces(
      [
        {
          id: 'board-card',
          name: 'agent-runtime-v2.4',
          pr: { number: 4218, state: 'open' },
          agents: [
            {
              agentType: 'claude-code',
              state: 'working',
              minutesAgo: 2,
              prompt: 'Validate schema and rollback safety'
            },
            { agentType: 'codex', state: 'waiting', minutesAgo: 6, prompt: 'Waiting on the plan' }
          ]
        }
      ],
      now
    )
    seedChangedFiles('board-card')
  },
  render: () => <Card workspace={worktree} />
})

const folder = defineFixture({
  width: 300,
  setup: () => {
    window.localStorage.setItem(WORKSPACE_CARD_PINNED_STORAGE_KEY, 'true')
  },
  render: () => <Card workspace={folderWorktree} />
})

export const cards = withAgents
export const pinnedCard = pinned
export const folderWorkspace = folder
