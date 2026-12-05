import * as z from 'zod'
import { lazyZodSchema } from '../schema/lazy-zod-schema'
import type { TuiAgent } from '../agent-launch/catalog/tui-agent'
import type { Automation } from './automation-definition'
import {
  GitHubWorkflowGateSchema,
  type GitHubWorkflowEvidence,
  type GitHubWorkflowGate,
  type GitHubWorkflowIssue
} from './github-workflow-gate'
import {
  PIPELINE_NODE_ID_PATTERN,
  PipelineNodeAgentSchema,
  PipelineNodeEffortSchema,
  PipelineNodeModelSchema,
  pipelineNodeConfigIssue,
  validatePipelineExecution,
  type PipelineExecutionDefaults,
  type PipelineNodeExecution,
  type PipelineNodeOverrides
} from './pipeline-node-execution'
import {
  pipelineTestGateSchema,
  type PipelineRuntimeTarget,
  type PipelineTestEvidence,
  type PipelineTestGate
} from './pipeline-runtime'

export const MAX_AUTOMATION_PIPELINE_NODES = 32
export const DEFAULT_PIPELINE_STEPS = 64
export const MAX_PIPELINE_STEPS = 256

export type AutomationPipelineNode = {
  id: string
  name?: string
  prompt: string
  agent?: TuiAgent
  model?: string
  effort?: string
  join?: 'all'
  dependsOn?: string[]
  githubGate?: GitHubWorkflowGate
  testGate?: PipelineTestGate
  workerAttempts?: number
}
export type PipelineEdge = { from: string; to: string; when?: string }
export type AutomationPipeline = {
  nodes: AutomationPipelineNode[]
  edges?: PipelineEdge[]
  entry?: string | string[]
  maxSteps?: number
}

export function pipelineGraph(pipeline: AutomationPipeline) {
  const nodes = pipeline.nodes.map(({ dependsOn, ...node }) =>
    dependsOn && dependsOn.length > 1 ? { ...node, join: 'all' as const } : node
  )
  const edges =
    pipeline.edges ??
    pipeline.nodes.flatMap(({ id, dependsOn }) =>
      (dependsOn ?? []).map((from): PipelineEdge => ({ from, to: id }))
    )
  const incoming = new Set(edges.map((edge) => edge.to))
  const entry =
    pipeline.entry === undefined
      ? nodes.filter((node) => !incoming.has(node.id)).map((node) => node.id)
      : [pipeline.entry].flat()
  return { nodes, edges, entry, maxSteps: pipeline.maxSteps ?? DEFAULT_PIPELINE_STEPS }
}

export type PipelineGraph = ReturnType<typeof pipelineGraph> & {
  githubIssue?: GitHubWorkflowIssue
  runtimeTarget?: PipelineRuntimeTarget
  defaults?: PipelineExecutionDefaults
  overrides?: PipelineNodeOverrides
}
export type PipelineVisit = {
  taskId: string
  nodeId: string
  round: number
  parents: string[]
  next?: string[]
  rejected?: string[]
  hold?: string
  github?: GitHubWorkflowEvidence
  test?: PipelineTestEvidence
  awaitingGitHubChecks?: true
  retryAttempt?: number
  routeEvidence?: { by: 'coordinator' | 'mio'; at: number; reason?: 'worker-failed' }
  execution?: PipelineNodeExecution
}
export type PipelineExecution = {
  graph: PipelineGraph
  visits: PipelineVisit[]
  resolvedNodes?: Record<string, PipelineNodeExecution>
  stopped?: string
}

export function pipelineWorkerCanRetry(state: PipelineExecution, visit: PipelineVisit): boolean {
  const attempts = state.graph.nodes.find((node) => node.id === visit.nodeId)?.workerAttempts
  return !state.stopped && !visit.next && (visit.retryAttempt ?? 1) < (attempts ?? 1)
}

export function pipelineWorkerFailureStops(
  state: PipelineExecution,
  visit: PipelineVisit
): boolean {
  return !visit.next && !pipelineWorkerCanRetry(state, visit)
}

export const AutomationPipelineSchema = lazyZodSchema(() => {
  const id = z.string().regex(PIPELINE_NODE_ID_PATTERN)
  return z
    .strictObject({
      nodes: z
        .array(
          z.strictObject({
            id,
            name: z.string().trim().min(1).max(120).optional(),
            prompt: z.string().trim().min(1).max(8000),
            agent: PipelineNodeAgentSchema.optional(),
            model: PipelineNodeModelSchema.optional(),
            effort: PipelineNodeEffortSchema.optional(),
            join: z.literal('all').optional(),
            dependsOn: z.array(id).max(MAX_AUTOMATION_PIPELINE_NODES).optional(),
            githubGate: GitHubWorkflowGateSchema.optional(),
            testGate: pipelineTestGateSchema(id).optional(),
            workerAttempts: z.number().int().min(2).max(5).optional()
          })
        )
        .min(1)
        .max(MAX_AUTOMATION_PIPELINE_NODES),
      edges: z
        .array(
          z.strictObject({ from: id, to: id, when: z.string().trim().min(1).max(500).optional() })
        )
        .max(1024)
        .optional(),
      entry: z.union([id, z.array(id).min(1).max(MAX_AUTOMATION_PIPELINE_NODES)]).optional(),
      maxSteps: z.number().int().min(1).max(MAX_PIPELINE_STEPS).optional()
    })
    .superRefine((pipeline, ctx) => {
      const issue = (message: string) => ctx.addIssue({ code: 'custom', message })
      if (pipeline.edges && pipeline.nodes.some((node) => node.dependsOn?.length)) {
        return issue('Use edges or dependsOn in one graph. Convert dependencies to edges first.')
      }
      const { nodes, edges, entry, maxSteps } = pipelineGraph(pipeline)
      const ids = new Set(nodes.map((node) => node.id))
      if (ids.size !== nodes.length) {
        return issue('Each pipeline node needs a unique id.')
      }
      if (edges.some(({ from, to }) => !ids.has(from) || !ids.has(to))) {
        return issue('An edge references an unknown node.')
      }
      if (new Set(edges.map(({ from, to }) => `${from}:${to}`)).size !== edges.length) {
        return issue('Duplicate directed edge.')
      }
      for (const node of nodes) {
        if (node.workerAttempts && (node.testGate || node.githubGate?.automatic)) {
          return issue('Worker retries apply only to nodes that start a worker.')
        }
        const executionIssue = pipelineNodeConfigIssue(node)
        if (executionIssue) {
          return issue(executionIssue)
        }
        if (node.testGate && node.githubGate) {
          return issue('A workflow node can have only one gate.')
        }
        if (node.testGate) {
          const { passed, failed } = node.testGate
          if (
            passed === failed ||
            [passed, failed].some(
              (to) => !edges.some((edge) => edge.from === node.id && edge.to === to)
            )
          ) {
            return issue('A test gate needs two distinct outgoing edges for its outcomes.')
          }
        }
        const gate = node.githubGate
        if (!gate) {
          continue
        }
        const targets =
          gate.kind === 'checks' ? [gate.passed, gate.failed] : [gate.merged, gate.changed]
        if (
          targets[0] === targets[1] ||
          targets.some((to) => !edges.some((edge) => edge.from === node.id && edge.to === to))
        ) {
          return issue('A GitHub gate needs two distinct outgoing edges for its outcomes.')
        }
        if (gate.kind === 'checks' && new Set(gate.required).size !== gate.required.length) {
          return issue('Required GitHub check names must be distinct.')
        }
      }
      if (!entry.length) {
        return issue('Select an entry for a graph with no zero-indegree nodes.')
      }
      if (entry.some((key) => !ids.has(key)) || new Set(entry).size !== entry.length) {
        return issue('Entry nodes must exist and be unique.')
      }
      if (entry.length > maxSteps) {
        return issue('The step limit must cover every entry node.')
      }
      const reachable = new Set(entry)
      for (const key of reachable) {
        for (const edge of edges) {
          if (edge.from === key) {
            reachable.add(edge.to)
          }
        }
      }
      if (reachable.size !== nodes.length) {
        issue('Every node must be reachable from an entry.')
      }
    })
})

export function assertPipelineTarget(
  automation: Pick<Automation, 'pipeline' | 'bot'> & Partial<Pick<Automation, 'agentId'>>
): void {
  if (!automation.pipeline) {
    return
  }
  const parsed = AutomationPipelineSchema.parse(automation.pipeline)
  if (automation.bot?.runsIn !== 'new' || automation.bot.resultsTo !== 'none') {
    throw new Error(
      'A pipeline runs in a dedicated bot chat. Use --runs-in new and --results-to none.'
    )
  }
  const defaultAgent = automation.bot.agentSetup?.agent ?? automation.agentId
  if (defaultAgent) {
    const setupLaunch = automation.bot.agentSetup?.launch
    const model = setupLaunch?.model
    const effort = model ? setupLaunch?.options?.effort : undefined
    validatePipelineExecution(parsed.nodes, {
      agent: defaultAgent,
      ...(model ? { model } : {}),
      ...(effort ? { effort } : {})
    })
  }
}
