import * as z from 'zod'
import type { AutomationPrecheckResult } from './history/automation-run'
import {
  DEFAULT_AUTOMATION_PRECHECK_TIMEOUT_SECONDS,
  MAX_AUTOMATION_PRECHECK_TIMEOUT_SECONDS
} from './launch/automation-precheck'
import type { GitHubWorkflowGate } from './github-workflow-gate'

export function pipelineTestGateSchema(id: z.ZodString) {
  return z.strictObject({
    command: z.string().trim().min(1).max(4000),
    timeoutSeconds: z
      .number()
      .int()
      .min(1)
      .max(MAX_AUTOMATION_PRECHECK_TIMEOUT_SECONDS)
      .default(DEFAULT_AUTOMATION_PRECHECK_TIMEOUT_SECONDS),
    passed: id,
    failed: id
  })
}

export type PipelineTestGate = z.output<ReturnType<typeof pipelineTestGateSchema>>
export type PipelineTestEvidence = AutomationPrecheckResult & { headSha?: string }
export type PipelineRuntimeTarget = { cwd: string; connectionId?: string }

export function runtimePipelineNode(node?: {
  testGate?: PipelineTestGate
  githubGate?: GitHubWorkflowGate
}): boolean {
  return Boolean(node?.testGate || node?.githubGate?.automatic)
}
