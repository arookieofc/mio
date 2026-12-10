import React from 'react'
import { ChevronDown } from 'lucide-react'
import { AgentStateDot } from '@/components/agent/status/AgentStateDot'
import { agentChildRowName } from '@/components/agent/status/agent-child-row-text'
import { useTranslate } from '@/i18n/use-translate'
import { useUiLanguageRevision } from '@/i18n/use-ui-language-revision'
import { cn } from '@/lib/class-names'
import type { AgentPaneThread } from '@/components/activity/threads/activity-thread-types'
import type { AgentChildRowModel } from '../../../../../shared/agent-status/presentation/agent-child-row-model'

/** Static indentation step per tree depth so compact session and subagent dots align cleanly. */
export function projectSessionIndentClass(depth: number): string {
  if (depth <= 0) {
    return 'ps-7'
  }
  if (depth === 1) {
    return 'ps-11'
  }
  if (depth === 2) {
    return 'ps-15'
  }
  return 'ps-19'
}

/** Vertical hairline guides centered under ancestor session status dots. */
export function ProjectSessionDepthGuides({ depth }: { depth: number }): React.JSX.Element | null {
  if (depth <= 0) {
    return null
  }
  return (
    <>
      {depth >= 1 ? (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 start-9 w-px bg-border/60"
        />
      ) : null}
      {depth >= 2 ? (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 start-13 w-px bg-border/60"
        />
      ) : null}
      {depth >= 3 ? (
        <span
          aria-hidden="true"
          className="pointer-events-none absolute inset-y-0 start-17 w-px bg-border/60"
        />
      ) : null}
    </>
  )
}

/** Expand/collapse toggle button for a session or nested subagent with children. */
export function ProjectSessionChildrenToggle({
  childCount,
  collapsed,
  placement,
  onToggle
}: {
  childCount: number
  collapsed: boolean
  placement: 'leading' | 'trailing'
  onToggle: () => void
}): React.JSX.Element {
  const t = useTranslate()
  const label = collapsed
    ? t(
        'auto.components.dashboard.DashboardAgentChildDisclosure.showChildAgents',
        'Show {{count}} child agents',
        {
          count: childCount,
          defaultValue_one: 'Show {{count}} child agent'
        }
      )
    : t(
        'auto.components.dashboard.DashboardAgentChildDisclosure.hideChildAgents',
        'Hide {{count}} child agents',
        {
          count: childCount,
          defaultValue_one: 'Hide {{count}} child agent'
        }
      )

  return (
    <button
      type="button"
      data-session-children-toggle=""
      aria-expanded={!collapsed}
      aria-label={label}
      onMouseDown={(event) => event.stopPropagation()}
      onClick={(event) => {
        event.stopPropagation()
        onToggle()
      }}
      className={cn(
        'inline-flex size-5 cursor-pointer items-center justify-center rounded-sm text-muted-foreground transition-colors hover:bg-accent hover:text-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-ring',
        placement === 'leading'
          ? 'absolute start-1.5 top-1/2 z-10 -translate-y-1/2'
          : 'absolute end-1 top-1/2 z-10 -translate-y-1/2'
      )}
    >
      <ChevronDown
        aria-hidden="true"
        className={cn('size-3 transition-transform duration-150', collapsed && '-rotate-90')}
      />
    </button>
  )
}

export const ProjectSessionSubagentRow = React.memo(function ProjectSessionSubagentRow({
  itemKey,
  parentThread,
  model,
  depth,
  hasChildren,
  childrenCollapsed,
  onToggleChildren,
  onSelect
}: {
  itemKey: string
  parentThread: AgentPaneThread
  model: AgentChildRowModel
  depth: number
  hasChildren: boolean
  childrenCollapsed: boolean
  onToggleChildren?: (key: string) => void
  onSelect?: (parentThread: AgentPaneThread, model: AgentChildRowModel) => void
}): React.JSX.Element {
  useUiLanguageRevision()
  const title = agentChildRowName(model)

  return (
    <div
      role="listitem"
      data-project-subagent-row=""
      data-session-depth={depth}
      data-worktree-card-surface="true"
      className="relative min-w-0 rounded-md worktree-sidebar-card-hover"
    >
      <ProjectSessionDepthGuides depth={depth} />
      <button
        type="button"
        title={title}
        onClick={() => onSelect?.(parentThread, model)}
        className={cn(
          'flex h-7 w-full min-w-0 cursor-pointer items-center gap-1.5 rounded-md text-left text-xs text-foreground/85 outline-none hover:text-foreground focus-visible:ring-1 focus-visible:ring-inset focus-visible:ring-ring',
          projectSessionIndentClass(depth),
          hasChildren ? 'pe-7' : 'pe-1.5'
        )}
      >
        <span className="inline-flex size-4 shrink-0 items-center justify-center">
          <AgentStateDot state={model.displayState} size="sm" title={null} />
        </span>
        <span className="min-w-0 flex-1 truncate">{title}</span>
        {hasChildren && childrenCollapsed ? (
          <span className="shrink-0 rounded-full bg-muted px-1.5 py-0.5 text-[10px] font-medium tabular-nums leading-none text-muted-foreground">
            {model.owned.length}
          </span>
        ) : null}
      </button>
      {hasChildren && onToggleChildren ? (
        <ProjectSessionChildrenToggle
          childCount={model.owned.length}
          collapsed={childrenCollapsed}
          placement="trailing"
          onToggle={() => onToggleChildren(itemKey)}
        />
      ) : null}
    </div>
  )
})
