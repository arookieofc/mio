import {
  AutomationPipelineSchema,
  type AutomationPipeline
} from '../../shared/automations/automation-pipeline'
import {
  applyPipelineNodeExecutionPatch,
  PIPELINE_NODE_ID_PATTERN,
  PipelineNodeAgentSchema,
  PipelineNodeEffortSchema,
  PipelineNodeModelSchema,
  validatePipelineExecution,
  type PipelineExecutionDefaults,
  type PipelineNodeExecutionOverride,
  type PipelineNodeOverrides
} from '../../shared/automations/pipeline-node-execution'
import { getRepeatedStringFlag } from '../arguments/flags'
import { RuntimeClientError } from '../runtime/connection/types'

export type PipelineNodeConfigEdit = {
  nodeId: string
  patch: PipelineNodeExecutionOverride | null
}

function tokenizeNodeSpec(raw: string, flagName: string): string[] {
  const tokens: string[] = []
  let current = ''
  let quote: '"' | "'" | null = null
  for (let i = 0; i < raw.length; i++) {
    const ch = raw[i]!
    if (quote) {
      if (ch === quote) {
        quote = null
      } else {
        current += ch
      }
      continue
    }
    if (ch === '"' || ch === "'") {
      quote = ch
      continue
    }
    if (/\s/.test(ch)) {
      if (current.length > 0) {
        tokens.push(current)
        current = ''
      }
      continue
    }
    current += ch
  }
  if (quote) {
    throw new RuntimeClientError('invalid_argument', `Unterminated quote in --${flagName}: ${raw}`)
  }
  if (current.length > 0) {
    tokens.push(current)
  }
  return tokens
}

function isClearToken(value: string): boolean {
  return value === 'none' || value === 'default' || value === 'clear'
}

function parseFieldValue<T>(
  raw: string,
  schema: {
    safeParse(
      v: unknown
    ): { success: true; data: T } | { success: false; error: { issues: { message: string }[] } }
  },
  flagName: string,
  field: string
): T | null {
  if (raw === 'none' || raw === 'default') {
    return null
  }
  const parsed = schema.safeParse(raw)
  if (!parsed.success) {
    const message = parsed.error.issues[0]?.message ?? `Invalid ${field} value.`
    throw new RuntimeClientError('invalid_argument', `Invalid --${flagName} (${field}): ${message}`)
  }
  return parsed.data
}

function parseSingleNodeSpec(
  raw: string,
  flagName: string,
  mode: 'config' | 'override'
): PipelineNodeConfigEdit {
  const tokens = tokenizeNodeSpec(raw.trim(), flagName)
  if (tokens.length < 2) {
    throw new RuntimeClientError(
      'invalid_argument',
      `Invalid --${flagName} "${raw}": expected "<nodeId> [agent=<agent|default>] [model=<id|none>] [effort=<level|none>]" or "<nodeId> clear".`
    )
  }
  const nodeId = tokens[0]!
  const rest = tokens.slice(1)
  if (!PIPELINE_NODE_ID_PATTERN.test(nodeId)) {
    throw new RuntimeClientError(
      'invalid_argument',
      `Invalid --${flagName}: "${nodeId}" is not a valid pipeline node id.`
    )
  }
  if (rest.length === 1 && isClearToken(rest[0]!)) {
    return {
      nodeId,
      patch: mode === 'config' ? null : { agent: null, model: null, effort: null }
    }
  }
  const patch: PipelineNodeExecutionOverride = {}
  const seen = new Set<string>()
  for (const token of rest) {
    if (isClearToken(token)) {
      throw new RuntimeClientError(
        'invalid_argument',
        `Invalid --${flagName} for node "${nodeId}": "${token}" cannot be combined with agent/model/effort fields.`
      )
    }
    const eq = token.indexOf('=')
    if (eq <= 0 || eq === token.length - 1) {
      throw new RuntimeClientError(
        'invalid_argument',
        `Invalid --${flagName} token "${token}" for node "${nodeId}": expected agent=..., model=..., or effort=....`
      )
    }
    const key = token.slice(0, eq)
    const value = token.slice(eq + 1)
    if (seen.has(key)) {
      throw new RuntimeClientError(
        'invalid_argument',
        `Duplicate "${key}" in --${flagName} for node "${nodeId}".`
      )
    }
    seen.add(key)
    switch (key) {
      case 'agent':
        patch.agent = parseFieldValue(value, PipelineNodeAgentSchema, flagName, 'agent')
        break
      case 'model':
        patch.model = parseFieldValue(value, PipelineNodeModelSchema, flagName, 'model')
        break
      case 'effort':
        patch.effort = parseFieldValue(value, PipelineNodeEffortSchema, flagName, 'effort')
        break
      default:
        throw new RuntimeClientError(
          'invalid_argument',
          `Unknown field "${key}" in --${flagName} for node "${nodeId}": use agent, model, or effort.`
        )
    }
  }
  return { nodeId, patch }
}

/** Parse repeated `--node-config` flags for `mio automations edit`. */
export function parseAutomationPipelineNodeConfigs(
  flags: Map<string, string | boolean>
): PipelineNodeConfigEdit[] | undefined {
  const entries = getRepeatedStringFlag(flags, 'node-config')
  if (entries.length === 0) {
    return undefined
  }
  const seenNodes = new Set<string>()
  return entries.map((raw) => {
    const parsed = parseSingleNodeSpec(raw, 'node-config', 'config')
    if (seenNodes.has(parsed.nodeId)) {
      throw new RuntimeClientError(
        'invalid_argument',
        `Duplicate --node-config for pipeline node "${parsed.nodeId}".`
      )
    }
    seenNodes.add(parsed.nodeId)
    return parsed
  })
}

/** Parse repeated `--node-override` flags for `mio automations run`. */
export function parseAutomationPipelineNodeOverrides(
  flags: Map<string, string | boolean>
): PipelineNodeOverrides | undefined {
  const entries = getRepeatedStringFlag(flags, 'node-override')
  if (entries.length === 0) {
    return undefined
  }
  const overrides: PipelineNodeOverrides = {}
  for (const raw of entries) {
    const parsed = parseSingleNodeSpec(raw, 'node-override', 'override')
    if (Object.hasOwn(overrides, parsed.nodeId)) {
      throw new RuntimeClientError(
        'invalid_argument',
        `Duplicate --node-override for pipeline node "${parsed.nodeId}".`
      )
    }
    overrides[parsed.nodeId] = parsed.patch ?? { agent: null, model: null, effort: null }
  }
  return overrides
}

/** Apply `--node-config` edits to a pipeline definition and validate against optional automation defaults. */
export function applyAutomationPipelineNodeConfigs(
  pipeline: AutomationPipeline,
  edits: readonly PipelineNodeConfigEdit[],
  defaults?: PipelineExecutionDefaults
): AutomationPipeline {
  const byId = new Map(pipeline.nodes.map((node) => [node.id, node]))
  for (const edit of edits) {
    if (!byId.has(edit.nodeId)) {
      throw new RuntimeClientError('invalid_argument', `Unknown pipeline node "${edit.nodeId}".`)
    }
  }
  const editById = new Map(edits.map((edit) => [edit.nodeId, edit.patch]))
  try {
    const updated: AutomationPipeline = {
      ...pipeline,
      nodes: pipeline.nodes.map((node) =>
        editById.has(node.id) ? applyPipelineNodeExecutionPatch(node, editById.get(node.id)!) : node
      )
    }
    const parsed = AutomationPipelineSchema.parse(updated)
    validatePipelineExecution(parsed.nodes, defaults)
    return parsed
  } catch (error) {
    if (error instanceof RuntimeClientError) {
      throw error
    }
    const message = error instanceof Error ? error.message : String(error)
    throw new RuntimeClientError('invalid_argument', message)
  }
}
