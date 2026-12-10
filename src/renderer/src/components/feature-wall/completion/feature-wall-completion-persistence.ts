import type { AgentsStepId } from '../../../../../shared/feature-education/explore/agents-orchestration-steps'
import {
  FEATURE_WALL_WORKFLOW_IDS,
  type FeatureWallWorkflowId
} from '../../../../../shared/feature-education/explore/feature-wall-workflows'
import type { ReviewStepId } from '../../../../../shared/feature-education/explore/review-steps'
import type { WorkbenchStepId } from '../../../../../shared/feature-education/explore/workbench-steps'

const PERSISTED_WORKFLOW_IDS = new Set<FeatureWallWorkflowId>(FEATURE_WALL_WORKFLOW_IDS)
const VISITED_WORKFLOWS_STORAGE_KEY = 'mio.featureWall.visitedWorkflows.v1'
const COMPLETED_WORKFLOWS_STORAGE_KEY = 'mio.featureWall.completedWorkflows.v1'
const PERSISTED_AGENT_STEP_IDS = new Set<AgentsStepId>(['statuses', 'usage', 'orchestration'])
const VISITED_AGENT_STEPS_STORAGE_KEY = 'mio.featureWall.visitedAgentSteps.v1'
const COMPLETED_AGENT_STEPS_STORAGE_KEY = 'mio.featureWall.completedAgentSteps.v1'
const PERSISTED_WORKBENCH_STEP_IDS = new Set<WorkbenchStepId>(['terminal', 'editor', 'browser'])
const VISITED_WORKBENCH_STEPS_STORAGE_KEY = 'mio.featureWall.visitedWorkbenchSteps.v1'
const COMPLETED_WORKBENCH_STEPS_STORAGE_KEY = 'mio.featureWall.completedWorkbenchSteps.v1'
const PERSISTED_REVIEW_STEP_IDS = new Set<ReviewStepId>(['notes', 'pr-view', 'ship'])
const VISITED_REVIEW_STEPS_STORAGE_KEY = 'mio.featureWall.visitedReviewSteps.v1'
const COMPLETED_REVIEW_STEPS_STORAGE_KEY = 'mio.featureWall.completedReviewSteps.v1'

function normalizePersistedIds<T extends string>(value: unknown, persisted: Set<T>): T[] {
  if (!Array.isArray(value)) {
    return []
  }
  const candidates = [...persisted]
  const seen = new Set<T>()
  for (const item of value) {
    const persistedId = typeof item === 'string' ? candidates.find((id) => id === item) : undefined
    if (persistedId !== undefined) {
      seen.add(persistedId)
    }
  }
  return [...seen]
}

function readPersistedIds<T extends string>(
  storageKey: string,
  normalize: (value: unknown) => T[]
): Set<T> {
  if (typeof localStorage === 'undefined') {
    return new Set()
  }
  try {
    return new Set(normalize(JSON.parse(localStorage.getItem(storageKey) ?? '[]')))
  } catch {
    return new Set()
  }
}

function persistId<T extends string>(
  id: T,
  persisted: Set<T>,
  storageKey: string,
  read: () => Set<T>
): void {
  if (!persisted.has(id) || typeof localStorage === 'undefined') {
    return
  }
  try {
    const next = read()
    next.add(id)
    localStorage.setItem(storageKey, JSON.stringify([...next]))
  } catch {
    // Storage may be blocked; React state still preserves progress in the open modal.
  }
}

export function normalizeFeatureWallVisitedWorkflows(value: unknown): FeatureWallWorkflowId[] {
  return normalizePersistedIds(value, PERSISTED_WORKFLOW_IDS)
}

export function normalizeFeatureWallVisitedAgentSteps(value: unknown): AgentsStepId[] {
  return normalizePersistedIds(value, PERSISTED_AGENT_STEP_IDS)
}

export function normalizeFeatureWallVisitedWorkbenchSteps(value: unknown): WorkbenchStepId[] {
  return normalizePersistedIds(value, PERSISTED_WORKBENCH_STEP_IDS)
}

export function normalizeFeatureWallVisitedReviewSteps(value: unknown): ReviewStepId[] {
  return normalizePersistedIds(value, PERSISTED_REVIEW_STEP_IDS)
}

export function readPersistedVisitedWorkflows(): Set<FeatureWallWorkflowId> {
  return readPersistedIds(VISITED_WORKFLOWS_STORAGE_KEY, normalizeFeatureWallVisitedWorkflows)
}

export function readPersistedCompletedWorkflows(): Set<FeatureWallWorkflowId> {
  return readPersistedIds(COMPLETED_WORKFLOWS_STORAGE_KEY, normalizeFeatureWallVisitedWorkflows)
}

export function readPersistedVisitedAgentSteps(): Set<AgentsStepId> {
  return readPersistedIds(VISITED_AGENT_STEPS_STORAGE_KEY, normalizeFeatureWallVisitedAgentSteps)
}

export function readPersistedCompletedAgentSteps(): Set<AgentsStepId> {
  return readPersistedIds(COMPLETED_AGENT_STEPS_STORAGE_KEY, normalizeFeatureWallVisitedAgentSteps)
}

export function readPersistedVisitedWorkbenchSteps(): Set<WorkbenchStepId> {
  return readPersistedIds(
    VISITED_WORKBENCH_STEPS_STORAGE_KEY,
    normalizeFeatureWallVisitedWorkbenchSteps
  )
}

export function readPersistedCompletedWorkbenchSteps(): Set<WorkbenchStepId> {
  return readPersistedIds(
    COMPLETED_WORKBENCH_STEPS_STORAGE_KEY,
    normalizeFeatureWallVisitedWorkbenchSteps
  )
}

export function readPersistedVisitedReviewSteps(): Set<ReviewStepId> {
  return readPersistedIds(VISITED_REVIEW_STEPS_STORAGE_KEY, normalizeFeatureWallVisitedReviewSteps)
}

export function readPersistedCompletedReviewSteps(): Set<ReviewStepId> {
  return readPersistedIds(
    COMPLETED_REVIEW_STEPS_STORAGE_KEY,
    normalizeFeatureWallVisitedReviewSteps
  )
}

export function persistVisitedWorkflow(id: FeatureWallWorkflowId): void {
  persistId(
    id,
    PERSISTED_WORKFLOW_IDS,
    VISITED_WORKFLOWS_STORAGE_KEY,
    readPersistedVisitedWorkflows
  )
}

export function persistCompletedWorkflow(id: FeatureWallWorkflowId): void {
  persistId(
    id,
    PERSISTED_WORKFLOW_IDS,
    COMPLETED_WORKFLOWS_STORAGE_KEY,
    readPersistedCompletedWorkflows
  )
}

export function persistVisitedAgentStep(id: AgentsStepId): void {
  persistId(
    id,
    PERSISTED_AGENT_STEP_IDS,
    VISITED_AGENT_STEPS_STORAGE_KEY,
    readPersistedVisitedAgentSteps
  )
}

export function persistCompletedAgentStep(id: AgentsStepId): void {
  persistId(
    id,
    PERSISTED_AGENT_STEP_IDS,
    COMPLETED_AGENT_STEPS_STORAGE_KEY,
    readPersistedCompletedAgentSteps
  )
}

export function persistVisitedWorkbenchStep(id: WorkbenchStepId): void {
  persistId(
    id,
    PERSISTED_WORKBENCH_STEP_IDS,
    VISITED_WORKBENCH_STEPS_STORAGE_KEY,
    readPersistedVisitedWorkbenchSteps
  )
}

export function persistCompletedWorkbenchStep(id: WorkbenchStepId): void {
  persistId(
    id,
    PERSISTED_WORKBENCH_STEP_IDS,
    COMPLETED_WORKBENCH_STEPS_STORAGE_KEY,
    readPersistedCompletedWorkbenchSteps
  )
}

export function persistVisitedReviewStep(id: ReviewStepId): void {
  persistId(
    id,
    PERSISTED_REVIEW_STEP_IDS,
    VISITED_REVIEW_STEPS_STORAGE_KEY,
    readPersistedVisitedReviewSteps
  )
}

export function persistCompletedReviewStep(id: ReviewStepId): void {
  persistId(
    id,
    PERSISTED_REVIEW_STEP_IDS,
    COMPLETED_REVIEW_STEPS_STORAGE_KEY,
    readPersistedCompletedReviewSteps
  )
}
