import * as z from 'zod'
import { lazyZodSchema } from '../schema/lazy-zod-schema'
import type { TuiAgent } from '../agent-launch/catalog/tui-agent'
import { isTuiAgent, TUI_AGENT_CONFIG } from '../agent-launch/catalog/tui-agent-config'
import { checkAgentLaunchModelPreferences } from '../agent-launch/choices/agent-launch-model-preferences'
import { getAgentSessionOptionLaunchCatalog } from '../agent-session/options/agent-session-option-catalog'
import type { Bot } from '../bot-types'
import { runtimePipelineNode, type PipelineTestGate } from './pipeline-runtime'
import type { GitHubWorkflowGate } from './github-workflow-gate'

export const PIPELINE_NODE_MODEL_MAX_LENGTH = 256
export const PIPELINE_NODE_EFFORT_MAX_LENGTH = 64
export const PIPELINE_NODE_ID_PATTERN = /^[a-zA-Z0-9][a-zA-Z0-9_-]{0,63}$/

export type PipelineNodeExecutionConfig = {
  agent?: TuiAgent
  model?: string
  effort?: string
}

export type PipelineExecutionDefaults = {
  agent: TuiAgent
  model?: string
  effort?: string
}

export type PipelineNodeExecutionOverride = {
  agent?: TuiAgent | null
  model?: string | null
  effort?: string | null
}

export type PipelineNodeOverrides = Record<string, PipelineNodeExecutionOverride>

export type PipelineNodeExecution = {
  agent: TuiAgent
  model?: string
  effort?: string
}

export type PipelineNodeExecutionTarget = PipelineNodeExecutionConfig & {
  id: string
  testGate?: PipelineTestGate
  githubGate?: GitHubWorkflowGate
}

const CONTROL_CHARS_RE = /[\r\n\0]/

let cachedKnownEfforts: ReadonlySet<string> | null = null

/** Union of effort values declared across all agent launch catalogs. */
export function knownPipelineEffortValues(): ReadonlySet<string> {
  if (cachedKnownEfforts) {
    return cachedKnownEfforts
  }
  const values = new Set<string>()
  for (const agent of Object.keys(TUI_AGENT_CONFIG).filter(isTuiAgent)) {
    const catalog = getAgentSessionOptionLaunchCatalog(agent)
    if (!catalog?.supportsWorkerLaunchPreferences) {
      continue
    }
    const options = [
      ...catalog.models.flatMap((model) => model.options),
      ...(catalog.unknownModelOptions ?? [])
    ]
    for (const option of options) {
      if (option.id === 'effort' && option.kind.type === 'select') {
        for (const choice of option.kind.choices) {
          if (choice.value) {
            values.add(choice.value)
          }
        }
      }
    }
  }
  cachedKnownEfforts = values
  return values
}

export const PipelineNodeAgentSchema = lazyZodSchema(() =>
  z.string().refine(isTuiAgent, {
    error: (issue) => `Unknown agent "${String(issue.input)}".`
  })
)

export const PipelineNodeModelSchema = lazyZodSchema(() =>
  z
    .string()
    .trim()
    .min(1, 'Model must be a non-empty string.')
    .max(
      PIPELINE_NODE_MODEL_MAX_LENGTH,
      `Model must be at most ${PIPELINE_NODE_MODEL_MAX_LENGTH} characters.`
    )
    .refine((value) => !CONTROL_CHARS_RE.test(value), 'Model cannot contain newlines or NUL bytes.')
)

export const PipelineNodeEffortSchema = lazyZodSchema(() =>
  z
    .string()
    .trim()
    .min(1, 'Effort must be a non-empty string.')
    .max(
      PIPELINE_NODE_EFFORT_MAX_LENGTH,
      `Effort must be at most ${PIPELINE_NODE_EFFORT_MAX_LENGTH} characters.`
    )
    .refine(
      (value) => !CONTROL_CHARS_RE.test(value),
      'Effort cannot contain newlines or NUL bytes.'
    )
)

export const PipelineNodeExecutionOverrideSchema = lazyZodSchema(() =>
  z
    .strictObject({
      agent: PipelineNodeAgentSchema.nullable().optional(),
      model: PipelineNodeModelSchema.nullable().optional(),
      effort: PipelineNodeEffortSchema.nullable().optional()
    })
    .refine(
      (override) =>
        override.agent !== undefined ||
        override.model !== undefined ||
        override.effort !== undefined,
      'Specify at least one of agent, model, or effort for a node override.'
    )
)

export const PipelineNodeOverridesSchema = lazyZodSchema(() =>
  z
    .record(z.string().regex(PIPELINE_NODE_ID_PATTERN), PipelineNodeExecutionOverrideSchema)
    .refine((overrides) => Object.keys(overrides).length <= 32, 'Too many node overrides.')
)

export function hasPipelineNodeExecutionFields(
  config: Pick<PipelineNodeExecutionConfig, 'agent' | 'model' | 'effort'>
): boolean {
  return config.agent !== undefined || config.model !== undefined || config.effort !== undefined
}

export function normalizePipelineExecutionDefaults(
  defaults: PipelineExecutionDefaults
): PipelineExecutionDefaults {
  const model = defaults.model?.trim() || undefined
  const effort = model ? defaults.effort?.trim() || undefined : undefined
  return {
    agent: defaults.agent,
    ...(model ? { model } : {}),
    ...(effort ? { effort } : {})
  }
}

/** Extract launch defaults for worker-start from a resolved automation bot target. */
export function pipelineExecutionDefaultsFromBot(
  bot: Pick<Bot, 'agent' | 'launch'>
): PipelineExecutionDefaults {
  const model = bot.launch?.model?.trim() || undefined
  const effort = model ? bot.launch?.options?.effort?.trim() || undefined : undefined
  if (!model) {
    return { agent: bot.agent }
  }
  const checked = checkAgentLaunchModelPreferences({
    agent: bot.agent,
    model,
    effort,
    openCodeModelLaunchSupported: true
  })
  if ('preferences' in checked && checked.preferences) {
    return { agent: bot.agent, ...checked.preferences }
  }
  const modelOnly = checkAgentLaunchModelPreferences({
    agent: bot.agent,
    model,
    openCodeModelLaunchSupported: true
  })
  if ('preferences' in modelOnly && modelOnly.preferences) {
    return { agent: bot.agent, ...modelOnly.preferences }
  }
  return { agent: bot.agent }
}

/** Validate a single pipeline node's standalone agent/model/effort fields (without automation defaults). */
export function pipelineNodeConfigIssue(node: PipelineNodeExecutionTarget): string | undefined {
  if (runtimePipelineNode(node)) {
    if (hasPipelineNodeExecutionFields(node)) {
      return `Node "${node.id}": worker agent, model, and effort settings apply only to nodes that start a worker.`
    }
    return undefined
  }
  if (node.effort !== undefined && node.model === undefined) {
    return `Node "${node.id}": effort requires model.`
  }
  if (node.agent !== undefined && (node.model !== undefined || node.effort !== undefined)) {
    const checked = checkAgentLaunchModelPreferences({
      agent: node.agent,
      model: node.model,
      effort: node.effort,
      openCodeModelLaunchSupported: true
    })
    if ('refusal' in checked) {
      return `Node "${node.id}": ${checked.refusal.message}`
    }
  } else if (node.effort !== undefined && !knownPipelineEffortValues().has(node.effort)) {
    return `Node "${node.id}": unsupported effort "${node.effort}".`
  }
  return undefined
}

/** Validate an already-resolved worker execution config using Mio's launch catalog rules. */
export function pipelineResolvedExecutionIssue(
  nodeId: string,
  execution: PipelineNodeExecution
): string | undefined {
  if (!isTuiAgent(execution.agent)) {
    return `Node "${nodeId}": unknown agent "${String(execution.agent)}".`
  }
  if (execution.effort !== undefined && execution.model === undefined) {
    return `Node "${nodeId}": effort requires model.`
  }
  if (execution.model !== undefined || execution.effort !== undefined) {
    const checked = checkAgentLaunchModelPreferences({
      agent: execution.agent,
      model: execution.model,
      effort: execution.effort,
      openCodeModelLaunchSupported: true
    })
    if ('refusal' in checked) {
      return `Node "${nodeId}": ${checked.refusal.message}`
    }
  }
  return undefined
}
