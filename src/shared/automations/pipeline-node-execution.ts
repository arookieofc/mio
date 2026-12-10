import type { TuiAgent } from '../agent-launch/catalog/tui-agent'
import { runtimePipelineNode } from './pipeline-runtime'
import {
  normalizePipelineExecutionDefaults,
  PipelineNodeOverridesSchema,
  pipelineNodeConfigIssue,
  pipelineResolvedExecutionIssue,
  type PipelineExecutionDefaults,
  type PipelineNodeExecution,
  type PipelineNodeExecutionConfig,
  type PipelineNodeExecutionOverride,
  type PipelineNodeExecutionTarget,
  type PipelineNodeOverrides
} from './pipeline-node-execution-schema'

export {
  hasPipelineNodeExecutionFields,
  knownPipelineEffortValues,
  normalizePipelineExecutionDefaults,
  PIPELINE_NODE_EFFORT_MAX_LENGTH,
  PIPELINE_NODE_ID_PATTERN,
  PIPELINE_NODE_MODEL_MAX_LENGTH,
  PipelineNodeAgentSchema,
  PipelineNodeEffortSchema,
  PipelineNodeExecutionOverrideSchema,
  PipelineNodeModelSchema,
  PipelineNodeOverridesSchema,
  pipelineExecutionDefaultsFromBot,
  pipelineNodeConfigIssue,
  pipelineResolvedExecutionIssue,
  type PipelineExecutionDefaults,
  type PipelineNodeExecution,
  type PipelineNodeExecutionConfig,
  type PipelineNodeExecutionOverride,
  type PipelineNodeExecutionTarget,
  type PipelineNodeOverrides
} from './pipeline-node-execution-schema'

/**
 * Merge a mid-run override patch onto an existing runtime override for one node.
 * Switching agent drops previous model/effort; switching model drops previous effort;
 * clearing model also clears effort; clearing agent resets model/effort unless supplied.
 */
export function mergePipelineNodeOverride(
  existing: PipelineNodeExecutionOverride | undefined,
  patch: PipelineNodeExecutionOverride
): PipelineNodeExecutionOverride {
  const next: PipelineNodeExecutionOverride = { ...existing }
  if (patch.agent !== undefined) {
    const agentChanged = patch.agent !== existing?.agent
    next.agent = patch.agent
    if (agentChanged) {
      if (patch.agent === null) {
        next.model = null
        next.effort = null
      } else {
        delete next.model
        delete next.effort
      }
    }
  }
  if (patch.model !== undefined) {
    const modelChanged = patch.model !== next.model
    next.model = patch.model
    if (patch.model === null) {
      next.effort = null
    } else if (modelChanged) {
      delete next.effort
    }
  }
  if (patch.effort !== undefined) {
    next.effort = patch.effort
  }
  return next
}

/**
 * Resolve effective execution for one worker node with precedence:
 * runtime/in-flight dynamic override > node schema config > automation/bot default.
 */
export function resolvePipelineNodeExecution(
  defaults: PipelineExecutionDefaults | undefined,
  node: PipelineNodeExecutionConfig,
  override?: PipelineNodeExecutionOverride
): PipelineNodeExecution | undefined {
  const base = defaults ? normalizePipelineExecutionDefaults(defaults) : undefined
  const baseAgent = base?.agent
  let agent: TuiAgent | undefined = baseAgent
  let model: string | undefined = base?.model
  let effort: string | undefined = base?.effort

  if (node.agent !== undefined) {
    if (node.agent !== agent) {
      model = undefined
      effort = undefined
    }
    agent = node.agent
  }
  if (node.model !== undefined) {
    if (node.model !== model) {
      effort = undefined
    }
    model = node.model
  }
  if (node.effort !== undefined) {
    effort = node.effort
  }

  if (override) {
    if (override.agent !== undefined) {
      if (override.agent === null) {
        agent = baseAgent
        model = base?.model
        effort = base?.effort
      } else {
        if (override.agent !== agent) {
          model = undefined
          effort = undefined
        }
        agent = override.agent
      }
    }
    if (override.model !== undefined) {
      if (override.model === null) {
        model = undefined
        effort = undefined
      } else {
        if (override.model !== model) {
          effort = undefined
        }
        model = override.model
      }
    }
    if (override.effort !== undefined) {
      effort = override.effort === null ? undefined : override.effort
    }
  }

  if (!agent) {
    return undefined
  }
  return {
    agent,
    ...(model !== undefined ? { model } : {}),
    ...(effort !== undefined ? { effort } : {})
  }
}

/** Validate all nodes (and optional overrides) against an optional default execution setup. */
export function validatePipelineExecution(
  nodes: readonly PipelineNodeExecutionTarget[],
  defaults?: PipelineExecutionDefaults,
  overrides?: PipelineNodeOverrides
): void {
  const byId = new Map(nodes.map((node) => [node.id, node]))
  if (overrides) {
    const parsed = PipelineNodeOverridesSchema.parse(overrides)
    for (const nodeId of Object.keys(parsed)) {
      const node = byId.get(nodeId)
      if (!node) {
        throw new Error(`Unknown workflow node "${nodeId}".`)
      }
      if (runtimePipelineNode(node)) {
        throw new Error(
          `Node "${nodeId}": worker agent, model, and effort settings apply only to nodes that start a worker.`
        )
      }
    }
  }
  for (const node of nodes) {
    const standalone = pipelineNodeConfigIssue(node)
    if (standalone) {
      throw new Error(standalone)
    }
    if (runtimePipelineNode(node)) {
      continue
    }
    const override = overrides?.[node.id]
    const resolved = resolvePipelineNodeExecution(defaults, node, override)
    if (resolved) {
      const issue = pipelineResolvedExecutionIssue(node.id, resolved)
      if (issue) {
        throw new Error(issue)
      }
    } else if (override?.effort && !override.model && !node.model) {
      throw new Error(`Node "${node.id}": effort requires model.`)
    }
  }
}

/** Compute resolved execution map for all worker nodes that have an identifiable agent. */
export function resolvePipelineNodes(graph: {
  nodes: readonly PipelineNodeExecutionTarget[]
  defaults?: PipelineExecutionDefaults
  overrides?: PipelineNodeOverrides
}): Record<string, PipelineNodeExecution> | undefined {
  const resolved: Record<string, PipelineNodeExecution> = {}
  for (const node of graph.nodes) {
    if (runtimePipelineNode(node)) {
      continue
    }
    const execution = resolvePipelineNodeExecution(graph.defaults, node, graph.overrides?.[node.id])
    if (execution) {
      resolved[node.id] = execution
    }
  }
  return Object.keys(resolved).length > 0 ? resolved : undefined
}

/** Apply a definition-level node execution patch (null clears all execution fields on that node). */
export function applyPipelineNodeExecutionPatch<T extends PipelineNodeExecutionTarget>(
  node: T,
  patch: PipelineNodeExecutionOverride | null
): T {
  if (runtimePipelineNode(node)) {
    throw new Error(
      `Node "${node.id}": worker agent, model, and effort settings apply only to nodes that start a worker.`
    )
  }
  const next: T = { ...node }
  if (patch === null) {
    delete next.agent
    delete next.model
    delete next.effort
    return next
  }
  if (patch.agent !== undefined) {
    if (patch.agent === null) {
      delete next.agent
      if (patch.model === undefined) {
        delete next.model
        delete next.effort
      }
    } else {
      if (patch.agent !== next.agent) {
        delete next.model
        delete next.effort
      }
      next.agent = patch.agent
    }
  }
  if (patch.model !== undefined) {
    if (patch.model === null) {
      delete next.model
      delete next.effort
    } else {
      if (patch.model !== next.model) {
        delete next.effort
      }
      next.model = patch.model
    }
  }
  if (patch.effort !== undefined) {
    if (patch.effort === null) {
      delete next.effort
    } else {
      next.effort = patch.effort
    }
  }
  return next
}

/** Format a node's execution config for CLI / UI display. */
export function formatPipelineNodeExecution(
  execution: Pick<PipelineNodeExecutionConfig, 'agent' | 'model' | 'effort'>
): string {
  const parts = [
    execution.agent,
    execution.model,
    execution.effort ? `effort ${execution.effort}` : undefined
  ].filter(Boolean)
  return parts.length > 0 ? parts.join(' · ') : 'default'
}

/** Format CLI `automations show` lines for a pipeline's nodes. */
export function formatPipelineShowLines(nodes: readonly PipelineNodeExecutionTarget[]): string[] {
  return [
    `Pipeline: ${nodes.map((node) => node.id).join(', ')}`,
    ...nodes.map((node) => {
      const summary = node.testGate
        ? 'testGate'
        : node.githubGate?.automatic
          ? `githubGate (${node.githubGate.kind}, automatic)`
          : formatPipelineNodeExecution(node)
      return `  ${node.id}: ${summary}`
    })
  ]
}

/** Format CLI `automations run` summary line for per-run node overrides. */
export function formatPipelineNodeOverridesSummary(overrides: PipelineNodeOverrides): string {
  return Object.entries(overrides)
    .map(([nodeId, override]) => {
      const parts = [
        override.agent !== undefined ? `agent=${override.agent ?? 'default'}` : undefined,
        override.model !== undefined ? `model=${override.model ?? 'none'}` : undefined,
        override.effort !== undefined ? `effort=${override.effort ?? 'none'}` : undefined
      ].filter(Boolean)
      return `${nodeId}(${parts.join(', ')})`
    })
    .join(', ')
}

/** Format worker-start CLI flags for a resolved node execution, omitting --effort when no model is set. */
export function formatPipelineWorkerStartFlags(execution: PipelineNodeExecution): string[] {
  const args = ['--agent', execution.agent]
  if (execution.model) {
    args.push('--model', execution.model)
    if (execution.effort) {
      args.push('--effort', execution.effort)
    }
  }
  return args
}
