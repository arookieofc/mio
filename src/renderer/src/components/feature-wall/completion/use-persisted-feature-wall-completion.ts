import { useCallback, useState } from 'react'
import type { AgentsStepId } from '../../../../../shared/feature-education/explore/agents-orchestration-steps'
import type { FeatureWallWorkflowId } from '../../../../../shared/feature-education/explore/feature-wall-workflows'
import type { ReviewStepId } from '../../../../../shared/feature-education/explore/review-steps'
import type { WorkbenchStepId } from '../../../../../shared/feature-education/explore/workbench-steps'
import {
  persistCompletedAgentStep,
  persistCompletedReviewStep,
  persistCompletedWorkbenchStep,
  persistCompletedWorkflow,
  persistVisitedAgentStep,
  persistVisitedReviewStep,
  persistVisitedWorkbenchStep,
  persistVisitedWorkflow,
  readPersistedCompletedAgentSteps,
  readPersistedCompletedReviewSteps,
  readPersistedCompletedWorkbenchSteps,
  readPersistedCompletedWorkflows,
  readPersistedVisitedAgentSteps,
  readPersistedVisitedReviewSteps,
  readPersistedVisitedWorkbenchSteps,
  readPersistedVisitedWorkflows
} from './feature-wall-completion-persistence'

export type PersistedFeatureWallCompletionState = {
  visitedWorkflows: Set<FeatureWallWorkflowId>
  visitedAgentSteps: Set<AgentsStepId>
  visitedWorkbenchSteps: Set<WorkbenchStepId>
  visitedReviewSteps: Set<ReviewStepId>
  completedWorkflows: Set<FeatureWallWorkflowId>
  completedAgentSteps: Set<AgentsStepId>
  completedWorkbenchSteps: Set<WorkbenchStepId>
  completedReviewSteps: Set<ReviewStepId>
  markWorkflowVisited: (id: FeatureWallWorkflowId) => void
  markAgentStepVisited: (id: AgentsStepId) => void
  markWorkbenchStepVisited: (id: WorkbenchStepId) => void
  markReviewStepVisited: (id: ReviewStepId) => void
  markWorkflowCompleted: (id: FeatureWallWorkflowId) => void
  markAgentStepCompleted: (id: AgentsStepId) => void
  markWorkbenchStepCompleted: (id: WorkbenchStepId) => void
  markReviewStepCompleted: (id: ReviewStepId) => void
}

function usePersistedCompletionSet<Id>(
  read: () => Set<Id>,
  persist: (id: Id) => void
): [Set<Id>, (id: Id) => void] {
  const [value, setValue] = useState(read)
  const mark = useCallback(
    (id: Id) => {
      persist(id)
      setValue((previous) => (previous.has(id) ? previous : new Set(previous).add(id)))
    },
    [persist]
  )
  return [value, mark]
}

export function usePersistedFeatureWallCompletion(): PersistedFeatureWallCompletionState {
  const [visitedWorkflows, markWorkflowVisited] = usePersistedCompletionSet(
    readPersistedVisitedWorkflows,
    persistVisitedWorkflow
  )
  const [visitedAgentSteps, markAgentStepVisited] = usePersistedCompletionSet(
    readPersistedVisitedAgentSteps,
    persistVisitedAgentStep
  )
  const [visitedWorkbenchSteps, markWorkbenchStepVisited] = usePersistedCompletionSet(
    readPersistedVisitedWorkbenchSteps,
    persistVisitedWorkbenchStep
  )
  const [visitedReviewSteps, markReviewStepVisited] = usePersistedCompletionSet(
    readPersistedVisitedReviewSteps,
    persistVisitedReviewStep
  )
  const [completedWorkflows, markWorkflowCompleted] = usePersistedCompletionSet(
    readPersistedCompletedWorkflows,
    persistCompletedWorkflow
  )
  const [completedAgentSteps, markAgentStepCompleted] = usePersistedCompletionSet(
    readPersistedCompletedAgentSteps,
    persistCompletedAgentStep
  )
  const [completedWorkbenchSteps, markWorkbenchStepCompleted] = usePersistedCompletionSet(
    readPersistedCompletedWorkbenchSteps,
    persistCompletedWorkbenchStep
  )
  const [completedReviewSteps, markReviewStepCompleted] = usePersistedCompletionSet(
    readPersistedCompletedReviewSteps,
    persistCompletedReviewStep
  )

  return {
    visitedWorkflows,
    visitedAgentSteps,
    visitedWorkbenchSteps,
    visitedReviewSteps,
    completedWorkflows,
    completedAgentSteps,
    completedWorkbenchSteps,
    completedReviewSteps,
    markWorkflowVisited,
    markAgentStepVisited,
    markWorkbenchStepVisited,
    markReviewStepVisited,
    markWorkflowCompleted,
    markAgentStepCompleted,
    markWorkbenchStepCompleted,
    markReviewStepCompleted
  }
}
