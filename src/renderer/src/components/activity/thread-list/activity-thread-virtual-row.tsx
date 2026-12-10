import type React from 'react'
import { useTranslate } from '@/i18n/use-translate'
import { clearActivityThread, isClearableActivityThread } from './activity-clear-completed'
import { ActivityStatusGroupHeader } from './activity-thread-controls'
import { ActivityThreadContextMenu } from './activity-thread-context-menu'
import { ActivityThreadRow } from './activity-thread-row'
import { ProjectSessionSubagentRow } from '../../sidebar/project-sessions/ProjectSessionSubagentRow'
import type { AgentChildRowModel } from '../../../../../shared/agent-status/presentation/agent-child-row-model'
import type { ActivityThreadGroup, AgentPaneThread } from '../threads/activity-thread-types'
import type { ActivityVirtualItemDescriptor } from './activity-thread-virtual-items'
import type { ActivityGroupBy } from '../../../../../shared/agent-status/presentation/agents-view-thread-filters'

export type ActivityGroupHeaderRenderer = (
  group: ActivityThreadGroup,
  collapsed: boolean,
  onToggle: () => void
) => React.ReactNode

type ContextMenuProps = Parameters<typeof ActivityThreadContextMenu>[0]

export function ActivityThreadVirtualRow({
  item,
  collapsed,
  onToggleGroup,
  selectedPaneKey,
  multiSelectedKeys,
  onSelectThread,
  onOpenThread,
  getContextMenuTargets,
  onJumpToWorkspace,
  onMarkThreadRead,
  onMarkThreadUnread,
  onMarkThreadsRead,
  onMarkThreadsUnread,
  canJumpToWorkspace,
  canMarkThreadUnread,
  compactMode,
  showJumpAction,
  groupBy,
  renderGroupHeader,
  onToggleSessionChildren,
  onSelectSubagent
}: {
  item: ActivityVirtualItemDescriptor
  collapsed: boolean
  onToggleGroup: (groupKey: string) => void
  selectedPaneKey: string | null
  multiSelectedKeys: ReadonlySet<string>
  onSelectThread: Parameters<typeof ActivityThreadRow>[0]['onSelect']
  onOpenThread: ContextMenuProps['onOpen']
  getContextMenuTargets: ContextMenuProps['getTargets']
  onJumpToWorkspace: Parameters<typeof ActivityThreadRow>[0]['onJump']
  onMarkThreadRead: Parameters<typeof ActivityThreadRow>[0]['onMarkRead']
  onMarkThreadUnread: Parameters<typeof ActivityThreadRow>[0]['onMarkUnread']
  onMarkThreadsRead: ContextMenuProps['onMarkManyRead']
  onMarkThreadsUnread: ContextMenuProps['onMarkManyUnread']
  canJumpToWorkspace: (thread: AgentPaneThread) => boolean
  canMarkThreadUnread: (thread: AgentPaneThread) => boolean
  compactMode: boolean
  showJumpAction: boolean
  groupBy: ActivityGroupBy
  renderGroupHeader?: ActivityGroupHeaderRenderer
  onToggleSessionChildren?: (key: string) => void
  onSelectSubagent?: (parentThread: AgentPaneThread, model: AgentChildRowModel) => void
}): React.JSX.Element {
  const t = useTranslate()
  if (item.type === 'header') {
    if (renderGroupHeader) {
      return <>{renderGroupHeader(item.group, collapsed, () => onToggleGroup(item.group.key))}</>
    }
    return (
      <div
        role="group"
        aria-label={t(
          'auto.components.activity.ActivityPrototypePage.a2b4437bfb',
          '{{value0}} activity',
          { value0: item.group.label }
        )}
        className="pb-1"
      >
        <ActivityStatusGroupHeader
          group={item.group}
          collapsed={collapsed}
          onToggle={() => onToggleGroup(item.group.key)}
        />
      </div>
    )
  }
  if (item.type === 'subagent') {
    return (
      <div className="pb-0.5">
        <ProjectSessionSubagentRow
          itemKey={item.key}
          parentThread={item.parentThread}
          model={item.model}
          depth={item.depth}
          hasChildren={item.hasChildren}
          childrenCollapsed={item.childrenCollapsed}
          onToggleChildren={onToggleSessionChildren}
          onSelect={onSelectSubagent}
        />
      </div>
    )
  }
  const canJump = canJumpToWorkspace(item.thread)
  const isOpen = item.thread.paneKey === selectedPaneKey
  return (
    <ActivityThreadContextMenu
      thread={item.thread}
      canJump={canJump}
      canMarkUnread={canMarkThreadUnread}
      getTargets={getContextMenuTargets}
      onOpen={onOpenThread}
      onJump={onJumpToWorkspace}
      onMarkRead={onMarkThreadRead}
      onMarkUnread={onMarkThreadUnread}
      onMarkManyRead={onMarkThreadsRead}
      onMarkManyUnread={onMarkThreadsUnread}
    >
      {(menuOpen) => (
        // Wrap the row: stacking two Radix triggers on its hover target would compose their refs.
        <div className="pb-0.5">
          <ActivityThreadRow
            thread={item.thread}
            selected={isOpen}
            multiSelected={!isOpen && multiSelectedKeys.has(item.thread.paneKey)}
            onSelect={onSelectThread}
            onJump={onJumpToWorkspace}
            onMarkRead={onMarkThreadRead}
            onMarkUnread={onMarkThreadUnread}
            onClear={isClearableActivityThread(item.thread) ? clearActivityThread : undefined}
            canJump={canJump}
            compactMode={compactMode}
            disableMarkUnread={!canMarkThreadUnread(item.thread)}
            showJumpAction={showJumpAction}
            groupBy={groupBy}
            compactSessionRow={renderGroupHeader !== undefined}
            depth={item.depth}
            childCount={item.childCount}
            childrenCollapsed={item.childrenCollapsed}
            onToggleChildren={onToggleSessionChildren}
            previewSuppressed={menuOpen}
          />
        </div>
      )}
    </ActivityThreadContextMenu>
  )
}
