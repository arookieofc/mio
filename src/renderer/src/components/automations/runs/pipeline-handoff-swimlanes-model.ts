import {
  pendingPipelineDecision,
  type PipelineDecisionKind
} from '../../../../../shared/automations/pipeline-run-summary'
import type {
  PipelineGraph,
  PipelineVisit
} from '../../../../../shared/automations/automation-pipeline'
import type { OrchestrationSessionWorker } from '../../../../../shared/orchestration-session-workers'

export type PipelineSwimlaneStatus =
  | 'pending'
  | 'ready'
  | 'working'
  | 'held'
  | 'approved-waiting'
  | 'rejected'
  | 'completed'
  | 'failed'

export type PipelineSwimlaneTask = {
  id: string
  status: string
  created_at?: string
  completed_at?: string | null
  dispatch_id?: string
}

export type PipelineSwimlaneLane = {
  id: string
  label: string
  role: 'worker' | 'gate'
  agent?: string
  order: number
}

export type PipelineSwimlaneGate = {
  id: string
  blockId: string
  kind: 'github' | 'test' | 'hold'
  state: 'pending' | 'approved' | 'rejected'
  label?: string
}

export type PipelineSwimlaneBlock = {
  id: string
  taskId: string
  nodeId: string
  nodeName: string
  laneId: string
  column: number
  round: number
  status: PipelineSwimlaneStatus
  decision?: PipelineDecisionKind
  hold?: string
  startedAt?: number
  completedAt?: number
  dispatchId?: string
  worker?: OrchestrationSessionWorker
  gate?: PipelineSwimlaneGate
}

export type PipelineSwimlaneHandoff = {
  id: string
  fromBlockId: string
  toBlockId: string
  viaGateId?: string
  reason?: string
}

export type PipelineHandoffSwimlanes = {
  lanes: PipelineSwimlaneLane[]
  blocks: PipelineSwimlaneBlock[]
  gates: PipelineSwimlaneGate[]
  handoffs: PipelineSwimlaneHandoff[]
  columnCount: number
  hasGitHubGate: boolean
  stopped?: string
}

export type PipelineHandoffSwimlaneInput = {
  graph: PipelineGraph
  visits: readonly PipelineVisit[]
  tasks: readonly PipelineSwimlaneTask[]
  workers?: readonly OrchestrationSessionWorker[]
  stopped?: string | false | null
}

function at(value: string | null | undefined): number | undefined {
  const parsed = Date.parse(value ?? '')
  return Number.isFinite(parsed) ? parsed : undefined
}

function blockId(visit: PipelineVisit, column: number): string {
  return `${visit.nodeId}:${visit.round}:${visit.taskId}:${column}`
}

function gateFor(visit: PipelineVisit, id: string): PipelineSwimlaneGate | undefined {
  if (visit.github) {
    return {
      id: `${id}:github`,
      blockId: id,
      kind: 'github',
      state:
        visit.github.state === 'failed' || visit.github.state === 'changed'
          ? 'rejected'
          : visit.github.state === 'pending'
            ? 'pending'
            : 'approved'
    }
  }
  if (visit.test) {
    return {
      id: `${id}:test`,
      blockId: id,
      kind: 'test',
      state: visit.test.exitCode === 0 ? 'approved' : 'rejected'
    }
  }
  if (visit.hold) {
    return {
      id: `${id}:hold`,
      blockId: id,
      kind: 'hold',
      state: 'pending',
      label: visit.hold
    }
  }
  return undefined
}

function statusFor(
  graph: PipelineGraph,
  task: PipelineSwimlaneTask | undefined,
  visit: PipelineVisit,
  stopped: boolean
): PipelineSwimlaneStatus {
  if (visit.rejected) {
    return 'rejected'
  }
  if (task?.status === 'failed') {
    return 'failed'
  }
  if (stopped && (task?.status === 'ready' || task?.status === 'pending')) {
    return 'held'
  }
  if (visit.hold) {
    return 'held'
  }
  if (task?.status === 'dispatched') {
    return 'working'
  }
  if (task?.status === 'ready') {
    return visit.testStartedAt ? 'working' : 'ready'
  }
  if (task?.status === 'pending') {
    return 'pending'
  }
  if (task?.status === 'completed') {
    const gateApproved =
      visit.github && (visit.github.state === 'passed' || visit.github.state === 'merged')
    const routesPending = !visit.next && graph.edges.some((edge) => edge.from === visit.nodeId)
    return gateApproved && routesPending ? 'approved-waiting' : 'completed'
  }
  return 'pending'
}

export function buildPipelineHandoffSwimlanes({
  graph,
  visits,
  tasks,
  workers,
  stopped
}: PipelineHandoffSwimlaneInput): PipelineHandoffSwimlanes {
  const tasksById = new Map(tasks.map((task) => [task.id, task]))
  const workersByDispatch = new Map(
    (workers ?? []).map((worker) => [worker.dispatchId, worker] as const)
  )
  const workerFor = (task: PipelineSwimlaneTask | undefined) =>
    task &&
    ((task.dispatch_id ? workersByDispatch.get(task.dispatch_id) : undefined) ??
      (workers ?? []).find((worker) => worker.taskId === task.id))
  const lanes: PipelineSwimlaneLane[] = graph.nodes.map((node, order) => ({
    id: node.id,
    label: node.name ?? node.id,
    role: node.githubGate || node.testGate ? 'gate' : 'worker',
    ...(node.workerLaunch?.agent || node.agent
      ? { agent: node.workerLaunch?.agent ?? node.agent }
      : {}),
    order
  }))
  const blocks: PipelineSwimlaneBlock[] = []
  const gates: PipelineSwimlaneGate[] = []
  visits.forEach((visit, column) => {
    const id = blockId(visit, column)
    const task = tasksById.get(visit.taskId)
    const gate = gateFor(visit, id)
    const block: PipelineSwimlaneBlock = {
      id,
      taskId: visit.taskId,
      nodeId: visit.nodeId,
      nodeName: graph.nodes.find((node) => node.id === visit.nodeId)?.name ?? visit.nodeId,
      laneId: visit.nodeId,
      column,
      round: visit.round,
      status: statusFor(graph, task, visit, Boolean(stopped)),
      ...(visit.hold ? { hold: visit.hold } : {}),
      ...(task?.dispatch_id ? { dispatchId: task.dispatch_id } : {}),
      ...(at(task?.created_at) !== undefined ? { startedAt: at(task?.created_at) } : {}),
      ...(at(task?.completed_at) !== undefined ? { completedAt: at(task?.completed_at) } : {})
    }
    const decision = pendingPipelineDecision(visit)
    if (decision) {
      block.decision = decision
    }
    const worker = workerFor(task)
    if (worker) {
      block.worker = worker
    }
    if (gate) {
      block.gate = gate
      gates.push(gate)
    }
    blocks.push(block)
  })
  const handoffs: PipelineSwimlaneHandoff[] = []
  const seen = new Set<string>()
  const add = (from: PipelineSwimlaneBlock, to: PipelineSwimlaneBlock, reason?: string) => {
    if (from.id === to.id) {
      return
    }
    const viaGateId = from.gate?.id
    const key = `${from.id}>${to.id}>${viaGateId ?? ''}`
    if (seen.has(key)) {
      return
    }
    seen.add(key)
    handoffs.push({
      id: key,
      fromBlockId: from.id,
      toBlockId: to.id,
      ...(viaGateId ? { viaGateId } : {}),
      ...(reason ? { reason } : {})
    })
  }
  const byTaskId = new Map(blocks.map((block) => [block.taskId, block] as const))
  const blockByVisitIndex = new Map(visits.map((_visit, index) => [index, blocks[index]]))
  visits.forEach((visit, index) => {
    const to = blockByVisitIndex.get(index)
    if (!to) {
      return
    }
    for (const parent of visit.parents) {
      const from = byTaskId.get(parent)
      if (from) {
        add(from, to, from.gate?.kind === 'hold' ? from.hold : undefined)
      }
    }
    for (const nextNode of visit.next ?? []) {
      for (let later = index + 1; later < visits.length; later++) {
        if (visits[later].nodeId !== nextNode) {
          continue
        }
        const next = blockByVisitIndex.get(later)
        if (next) {
          add(to, next, visit.routeEvidence?.reason)
        }
        break
      }
    }
  })
  return {
    lanes,
    blocks,
    gates,
    handoffs,
    columnCount: visits.length,
    hasGitHubGate: visits.some((visit) => visit.github !== undefined),
    ...(stopped ? { stopped } : {})
  }
}
