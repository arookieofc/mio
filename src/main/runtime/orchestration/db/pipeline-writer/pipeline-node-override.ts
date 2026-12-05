import {
  mergePipelineNodeOverride,
  PipelineNodeExecutionOverrideSchema,
  pipelineResolvedExecutionIssue,
  resolvePipelineNodeExecution,
  type PipelineNodeExecutionOverride,
  type PipelineNodeOverrides
} from '../../../../../shared/automations/pipeline-node-execution'
import { runtimePipelineNode } from '../../../../../shared/automations/pipeline-runtime'
import { OrchestrationError } from '../../orchestration-error'
import { runLifecycleWriteTransaction } from '../lifecycle-write-transaction-runner'
import { readPipelineExecution } from '../tasks/pipeline-execution'
import { saveGraphAndVisits, type PipelineWriteStore } from './pipeline-visit-store'
import type { PipelineCoordinator, PipelineOverrideResult } from './pipeline-writer-protocol'

export function assertPipelineCoordinatorFence(
  db: PipelineWriteStore,
  run: PipelineCoordinator
): void {
  const current = db.getRunRaw(run.id)
  if (
    !current ||
    current.legacy !== 0 ||
    current.consumer_generation !== run.consumer_generation ||
    current.coordinator_mio_session_id !== run.coordinator_mio_session_id ||
    current.coordinator_mio_session_id_generation !== run.coordinator_mio_session_id_generation ||
    current.coordinator_handle !== run.coordinator_handle ||
    current.coordinator_pane_key !== run.coordinator_pane_key
  ) {
    throw new OrchestrationError('consumer_fenced', 'The workflow coordinator changed.', {
      effectsApplied: false
    })
  }
}

export function overridePipelineNode(
  db: PipelineWriteStore,
  run: PipelineCoordinator,
  nodeId: string,
  override: PipelineNodeExecutionOverride | null,
  assertOpen: () => void = () => {}
): PipelineOverrideResult {
  const runId = run.id
  return runLifecycleWriteTransaction(db.db, 'override_pipeline', () => {
    assertOpen()
    assertPipelineCoordinatorFence(db, run)
    const state = readPipelineExecution(db, runId)
    if (!state) {
      throw new Error('Unknown workflow.')
    }
    if (state.stopped) {
      throw new Error(state.stopped)
    }
    const node = state.graph.nodes.find((entry) => entry.id === nodeId)
    if (!node) {
      throw new Error(`Unknown workflow node "${nodeId}".`)
    }
    if (runtimePipelineNode(node)) {
      throw new Error(
        `Node "${nodeId}": worker agent, model, and effort settings apply only to nodes that start a worker.`
      )
    }
    const nextOverrides: PipelineNodeOverrides = { ...state.graph.overrides }
    let nextNodeOverride: PipelineNodeExecutionOverride | undefined
    if (override === null) {
      delete nextOverrides[nodeId]
    } else {
      const parsed = PipelineNodeExecutionOverrideSchema.parse(override)
      nextNodeOverride = mergePipelineNodeOverride(nextOverrides[nodeId], parsed)
      nextOverrides[nodeId] = nextNodeOverride
    }
    const resolved = resolvePipelineNodeExecution(state.graph.defaults, node, nextNodeOverride)
    if (!resolved) {
      throw new Error(
        `Node "${nodeId}": cannot resolve an agent for this node. Specify --agent explicitly.`
      )
    }
    const issue = pipelineResolvedExecutionIssue(nodeId, resolved)
    if (issue) {
      throw new Error(issue)
    }
    if (Object.keys(nextOverrides).length > 0) {
      state.graph.overrides = nextOverrides
    } else {
      delete state.graph.overrides
    }
    const updatedVisitTaskIds: string[] = []
    for (const visit of state.visits) {
      if (visit.nodeId !== nodeId) {
        continue
      }
      const status = db.getTask(visit.taskId)?.status
      if (status === 'ready' || status === 'pending') {
        visit.execution = resolved
        updatedVisitTaskIds.push(visit.taskId)
      }
    }
    saveGraphAndVisits(db, runId, state)
    assertOpen()
    return {
      nodeId,
      override: nextNodeOverride ?? null,
      resolved,
      updatedVisitTaskIds
    }
  })
}
