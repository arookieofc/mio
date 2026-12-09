import {
  bugfixRegressionSchema,
  type BugfixRegression
} from '../../../shared/automations/bugfix-regression'
import type {
  PipelineExecution,
  PipelineVisit
} from '../../../shared/automations/automation-pipeline'

function readRunRegressionAcceptance(result: string | null | undefined) {
  try {
    const report = JSON.parse(result ?? '')
    if (
      report?.provenance === 'worker_report' &&
      report.outcome === 'succeeded' &&
      typeof report.body === 'string'
    ) {
      return bugfixRegressionSchema.parse(JSON.parse(report.body))
    }
  } catch {
    // Task reports are retained in the Run even when their body cannot be used as a check.
  }
  throw new Error(
    'Before routing to reproduction, use --acceptance-file <path|-> with the check prepared for this Run: criterion, command, inputs, failure, success and verify. The preparation report contained no valid check.'
  )
}

function hasRunScopedRegression(state: PipelineExecution): boolean {
  return state.graph.nodes.some(
    (node) =>
      node.testGate && 'regression' in node.testGate && node.testGate.regression === 'from-run'
  )
}

export function declinedDefectReason(
  state: PipelineExecution,
  visit: PipelineVisit,
  decision: { next?: string[]; reason?: string; acceptance?: BugfixRegression }
) {
  return decision.next?.length === 0 &&
    !decision.acceptance &&
    visit.hold &&
    decision.reason &&
    hasRunScopedRegression(state)
    ? `Defect verification stopped: ${decision.reason}`
    : undefined
}

export function bindRunRegressionAcceptance(
  state: PipelineExecution,
  visit: PipelineVisit,
  next: string[],
  proposed: BugfixRegression | undefined,
  report: string | null
) {
  const destination = state.graph.nodes.find(
    (node) =>
      next.includes(node.id) &&
      node.testGate &&
      'regression' in node.testGate &&
      node.testGate.regression === 'from-run' &&
      node.testGate.operation === 'reproduce'
  )
  if (destination) {
    const acceptance = proposed ?? readRunRegressionAcceptance(report)
    const gate = destination.testGate
    if (
      gate &&
      'projectVerify' in gate &&
      gate.projectVerify &&
      acceptance.verify !== gate.projectVerify
    ) {
      throw new Error(
        `Use the configured project verification command in this Run: ${gate.projectVerify}`
      )
    }
    visit.acceptance = acceptance
  } else if (proposed) {
    throw new Error('Acceptance can only be recorded when routing to a Run-scoped reproduction.')
  } else if (
    !next.length &&
    hasRunScopedRegression(state) &&
    !state.graph.nodes.find((node) => node.id === visit.nodeId)?.testGate
  ) {
    throw new Error(
      'Route to the next check or hold with the missing information before finishing this defect Run.'
    )
  }
}
