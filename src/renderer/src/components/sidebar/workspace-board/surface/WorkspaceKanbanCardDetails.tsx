import React from 'react'
import { GitBranch, GitPullRequest, Pin, PinOff, Users } from 'lucide-react'
import { cn } from '@/lib/class-names'
import { AgentStateDot } from '@/components/agent/status/AgentStateDot'
import { useTranslate } from '@/i18n/use-translate'
import type { WorkspaceAgentState, WorkspaceCardDetails } from './workspace-kanban-card-details'

export const WORKSPACE_AGENT_STATE_DOT: Record<
  WorkspaceAgentState,
  'working' | 'waiting' | 'failed' | 'done'
> = {
  working: 'working',
  waiting: 'waiting',
  failed: 'failed',
  done: 'done',
  idle: 'waiting'
}

const STATE_ORDER: readonly WorkspaceAgentState[] = ['working', 'waiting', 'failed', 'done', 'idle']

/**
 * One card-level control: a summary line that is always visible, a pin for keeping the details
 * open, and a hairline body that expands without hover. Folder workspaces keep only their real
 * facts, so no branch or diff is invented for them.
 */
export function WorkspaceKanbanCardDetails({
  details,
  pinned,
  expanded,
  onTogglePinned,
  activeAgentFilter,
  onSelectAgentFilter,
  onActivateAgent,
  visibleAgents
}: {
  details: WorkspaceCardDetails
  pinned: boolean
  expanded: boolean
  onTogglePinned: () => void
  activeAgentFilter: WorkspaceAgentState | undefined
  onSelectAgentFilter: (state: WorkspaceAgentState | undefined) => void
  onActivateAgent?: (paneKey: string) => void
  visibleAgents: WorkspaceCardDetails['agents']
}): React.JSX.Element {
  const t = useTranslate()
  const filterCounts = STATE_ORDER.filter((state) => details.agentCounts[state] > 0)
  const changeLabel =
    details.changedFileCount > 0
      ? t('components.sidebar.workspaceBoard.changedFiles', '{{count}} changed', {
          count: details.changedFileCount,
          defaultValue_one: '{{count}} changed'
        })
      : t('components.sidebar.workspaceBoard.cleanTree', 'No changes')

  return (
    <div
      className="mt-1 overflow-hidden rounded-lg border border-border bg-card/50"
      onPointerDown={(event) => event.stopPropagation()}
    >
      <div className="flex items-center gap-1 px-1.5 py-1">
        <span className="inline-flex min-h-5 min-w-0 flex-1 items-center gap-1 text-2xs text-muted-foreground">
          {details.kind === 'git-worktree' ? (
            <GitBranch aria-hidden className="size-3 shrink-0" />
          ) : (
            <Users aria-hidden className="size-3 shrink-0" />
          )}
          {details.kind === 'folder' ? (
            <span className="min-w-0 truncate">
              {t('components.sidebar.workspaceBoard.folderWorkspace', 'Folder workspace')}
            </span>
          ) : (
            <>
              <span className="min-w-0 truncate font-mono">{details.branch ?? '—'}</span>
              <span aria-hidden className="shrink-0">
                ·
              </span>
              <span className="shrink-0 whitespace-nowrap tabular-nums">{changeLabel}</span>
            </>
          )}
        </span>
        <span className="inline-flex shrink-0 items-center gap-0.5 tabular-nums">
          {filterCounts.map((state) => (
            <span key={state} className="inline-flex items-center">
              <AgentStateDot state={WORKSPACE_AGENT_STATE_DOT[state]} size="sm" title={null} />
            </span>
          ))}
        </span>
        <button
          type="button"
          aria-pressed={pinned}
          aria-expanded={expanded}
          aria-label={
            pinned
              ? t('components.sidebar.workspaceBoard.unpinDetails', 'Unpin card details')
              : t('components.sidebar.workspaceBoard.pinDetails', 'Pin card details open')
          }
          title={
            pinned
              ? t('components.sidebar.workspaceBoard.unpinDetails', 'Unpin card details')
              : t('components.sidebar.workspaceBoard.pinDetails', 'Pin card details open')
          }
          onClick={(event) => {
            event.stopPropagation()
            onTogglePinned()
          }}
          className={cn(
            'inline-flex size-5 shrink-0 items-center justify-center rounded-md transition-colors motion-reduce:transition-none',
            'focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none',
            pinned
              ? 'bg-background text-foreground shadow-xs'
              : 'text-muted-foreground hover:bg-accent hover:text-foreground'
          )}
        >
          {pinned ? (
            <PinOff aria-hidden className="size-3" />
          ) : (
            <Pin aria-hidden className="size-3" />
          )}
        </button>
      </div>
      {expanded ? (
        <div className="grid grid-rows-[1fr] transition-[grid-template-rows,opacity] duration-200 motion-reduce:transition-none">
          <div className="overflow-hidden">
            <div className="divide-y divide-border/50 border-t border-border/50">
              {filterCounts.length > 0 ? (
                <div className="flex items-center gap-1 px-1.5 py-1">
                  <div className="flex min-w-0 flex-wrap items-center gap-0.5 rounded-md border border-border/50 bg-muted/70 p-0.5">
                    {filterCounts.map((state) => {
                      const selected = activeAgentFilter === state
                      return (
                        <button
                          key={state}
                          type="button"
                          aria-pressed={selected}
                          onClick={(event) => {
                            event.stopPropagation()
                            onSelectAgentFilter(selected ? undefined : state)
                          }}
                          className={cn(
                            'inline-flex min-h-5 items-center gap-1 rounded-md px-1 text-2xs tabular-nums transition-colors motion-reduce:transition-none',
                            'focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none',
                            selected
                              ? 'bg-background text-foreground shadow-xs'
                              : 'text-muted-foreground hover:text-foreground'
                          )}
                        >
                          <AgentStateDot
                            state={WORKSPACE_AGENT_STATE_DOT[state]}
                            size="sm"
                            title={null}
                          />
                          {details.agentCounts[state]}
                        </button>
                      )
                    })}
                  </div>
                  {details.review ? (
                    <span className="ml-auto inline-flex min-w-0 items-center gap-1 text-2xs text-muted-foreground">
                      <GitPullRequest aria-hidden className="size-3 shrink-0" />
                      <span className="truncate tabular-nums">#{details.review.number}</span>
                    </span>
                  ) : null}
                </div>
              ) : null}
              {visibleAgents.length > 0 ? (
                <ul className="flex flex-col">
                  {visibleAgents.map((agent) => (
                    <li key={agent.paneKey}>
                      <button
                        type="button"
                        onClick={(event) => {
                          event.stopPropagation()
                          onActivateAgent?.(agent.paneKey)
                        }}
                        disabled={!onActivateAgent}
                        className="flex w-full items-center gap-1.5 px-1.5 py-1 text-left text-2xs text-muted-foreground hover:bg-accent/50 focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring focus-visible:outline-none disabled:cursor-default disabled:hover:bg-transparent"
                      >
                        <AgentStateDot
                          state={WORKSPACE_AGENT_STATE_DOT[agent.state]}
                          size="sm"
                          title={null}
                        />
                        <span className="min-w-0 flex-1 truncate">{agent.label}</span>
                      </button>
                    </li>
                  ))}
                </ul>
              ) : null}
            </div>
          </div>
        </div>
      ) : null}
    </div>
  )
}
