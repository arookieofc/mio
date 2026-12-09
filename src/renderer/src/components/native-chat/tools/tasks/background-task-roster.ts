// Localize the shared background-task grouping vocabulary.

import type { AgentSessionBackgroundTask } from '../../../../../../shared/agent-session/background-tasks/agent-session-background-task-wire'
import type { AgentChildRowContext } from '../../../../../../shared/agent-status/presentation/agent-child-row-model'
import type { AgentChildWorkView } from '../../../../../../shared/agent-status/child-work/agent-status-child-work-view'
import {
  backgroundTaskGroupLabel as groupLabel,
  buildBackgroundTaskGroups as buildGroups,
  buildBackgroundTaskGroupsFromViews,
  type BackgroundTaskGroup
} from '../../../../../../shared/agent-status/presentation/background-tasks/background-task-roster'
import { sayBackgroundTaskTranslated as say } from './background-task-words-text'

type TaskKind = AgentSessionBackgroundTask['kind']

export type BackgroundTaskStatusProps = {
  tasks: readonly AgentSessionBackgroundTask[]
  settledTasks: readonly AgentSessionBackgroundTask[]
  /** The host's child views, when it publishes them; rows then read these instead of the tasks. */
  childViews?: readonly AgentChildWorkView[]
  /** Use the sidebar’s parent context to qualify child state; without it, trust reported live claims. */
  childRowContext?: AgentChildRowContext
  supportsTaskStop: boolean
  /** Offer untargeted Stop only when the provider can perform it. */
  offersStopAll: boolean
  /** Some running work is not listed, so the rows are not the whole roster. */
  incomplete?: boolean
  stoppingTaskIds: ReadonlySet<string>
  stoppingAll: boolean
  /** Let monitoring speak only when idle; a running turn owns the indicator. */
  indicatorActive: boolean
  isVisible: boolean
  /** Parent-owned expansion survives temporary empty rosters, which unmount this strip and flush settled rows. */
  expanded: boolean
  onExpandedChange: (expanded: boolean) => void
  onStop: (taskId?: string) => void
  /** Open a listed agent's own view. */
  onShowAgent?: (providerId: string) => void
  /** The agent whose view the pane shows. */
  currentAgentId?: string | null
}

export function buildBackgroundTaskGroups(
  tasks: readonly AgentSessionBackgroundTask[],
  settledTasks: readonly AgentSessionBackgroundTask[]
): BackgroundTaskGroup[] {
  return buildGroups(tasks, settledTasks, say)
}

/** The strip's rows: the host's child views when it publishes them, else its task roster. */
export function structuredSessionBackgroundTaskGroups(
  tasks: readonly AgentSessionBackgroundTask[],
  settledTasks: readonly AgentSessionBackgroundTask[],
  childViews: readonly AgentChildWorkView[] | undefined,
  childRowContext: AgentChildRowContext | undefined
): BackgroundTaskGroup[] {
  return childViews !== undefined
    ? buildBackgroundTaskGroupsFromViews(childViews, childRowContext)
    : buildBackgroundTaskGroups(tasks, settledTasks)
}

export function backgroundTaskGroupLabel(kind: TaskKind): string {
  return groupLabel(kind, say)
}
