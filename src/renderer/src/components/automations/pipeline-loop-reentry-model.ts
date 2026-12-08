import { didAutomationPrecheckPass } from '../../../../shared/automations/launch/automation-precheck'
import type {
  PipelineEdge,
  PipelineVisit
} from '../../../../shared/automations/automation-pipeline'

export type PipelineLoopReentryReason = 'hold' | 'test-failed' | 'failed' | 'route'

export type PipelineLoopReentryRound = {
  round: number
  taskId: string
  reasons: PipelineLoopReentryReason[]
  fromTaskId?: string
  /** The recorded route time of the visit that started this round. */
  at?: number
}

export type PipelineLoopReentryEdge = {
  from: string
  to: string
  /** Full graph re-entries onto `to` along this back edge; worker retries are excluded. */
  count: number
  /** Same-node worker attempts at `to` (retryAttempt > 1), which are not graph re-entries. */
  workerRetries: number
  rounds: PipelineLoopReentryRound[]
}

type LoopGraph = {
  edges: readonly PipelineEdge[]
  nodes: readonly { id: string }[]
}

function reachableFrom(edges: readonly PipelineEdge[], start: string): Set<string> {
  const seen = new Set<string>()
  const pending = [start]
  while (pending.length) {
    const id = pending.pop()!
    for (const edge of edges) {
      if (edge.from === id && !seen.has(edge.to)) {
        seen.add(edge.to)
        pending.push(edge.to)
      }
    }
  }
  return seen
}

function reentryReasons(
  source: PipelineVisit,
  sourceStatus: string | undefined
): PipelineLoopReentryReason[] {
  const reasons: PipelineLoopReentryReason[] = []
  if (source.hold) {
    reasons.push('hold')
  }
  if (source.test && !didAutomationPrecheckPass(source.test)) {
    reasons.push('test-failed')
  }
  if (sourceStatus === 'failed') {
    reasons.push('failed')
  }
  return reasons.length ? reasons : ['route']
}

/** Why: a retried worker visits its node again with retryAttempt > 1; only routing starts a new round. */
function isGraphRound(visit: PipelineVisit): boolean {
  return visit.round > 1 && (visit.retryAttempt ?? 1) === 1
}

export function pipelineLoopReentryEdges({
  graph,
  visits,
  taskStatuses = new Map<string, string>()
}: {
  graph: LoopGraph
  visits: readonly PipelineVisit[]
  taskStatuses?: ReadonlyMap<string, string>
}): PipelineLoopReentryEdge[] {
  const nodeOrder = new Map(graph.nodes.map((node, index) => [node.id, index]))
  const edges: PipelineLoopReentryEdge[] = []
  for (const edge of graph.edges) {
    if (edge.from === edge.to || !isBackEdge(graph.edges, nodeOrder, edge)) {
      continue
    }
    const rounds: PipelineLoopReentryRound[] = []
    visits.forEach((visit, index) => {
      if (visit.nodeId !== edge.to || !isGraphRound(visit)) {
        return
      }
      const earlier = visits
        .map((candidate, candidateIndex) => ({ candidate, candidateIndex }))
        .filter(
          ({ candidate, candidateIndex }) =>
            candidate.nodeId === edge.from && candidateIndex < index
        )
        .sort(
          (left, right) =>
            (right.candidate.routeEvidence?.at ?? 0) - (left.candidate.routeEvidence?.at ?? 0) ||
            right.candidateIndex - left.candidateIndex
        )
      // Why: join visits list every arrival as a parent, so only a real parent proves this edge.
      const source = earlier.find(({ candidate }) => visit.parents.includes(candidate.taskId))
      if (!source) {
        return
      }
      rounds.push({
        round: visit.round,
        taskId: visit.taskId,
        reasons: reentryReasons(source.candidate, taskStatuses.get(source.candidate.taskId)),
        fromTaskId: source.candidate.taskId,
        ...(source.candidate.routeEvidence?.at !== undefined
          ? { at: source.candidate.routeEvidence.at }
          : {})
      })
    })
    const workerRetries = visits.filter(
      (visit) => visit.nodeId === edge.to && (visit.retryAttempt ?? 1) > 1
    ).length
    if (rounds.length === 0 && workerRetries === 0) {
      continue
    }
    edges.push({
      from: edge.from,
      to: edge.to,
      count: rounds.length,
      workerRetries,
      rounds: rounds.sort((left, right) => left.round - right.round)
    })
  }
  return edges
}

/** Why: a cycle marks every edge on it; only an edge returning to an earlier node is a back edge. */
function isBackEdge(
  edges: readonly PipelineEdge[],
  nodeOrder: ReadonlyMap<string, number>,
  edge: PipelineEdge
): boolean {
  const from = nodeOrder.get(edge.from)
  const to = nodeOrder.get(edge.to)
  if (from !== undefined && to !== undefined) {
    return to <= from
  }
  return reachableFrom(edges, edge.to).has(edge.from)
}

export function pipelineLoopReentryKey(edge: Pick<PipelineLoopReentryEdge, 'from' | 'to'>): string {
  return `${edge.from}:${edge.to}`
}
