import type { PipelineVisit } from '../../../../../shared/automations/automation-pipeline'
import type { RegressionEvidence } from '../../../../../shared/automations/bugfix-regression'
import type { PipelineFinding, PipelineFindingSource } from './pipeline-finding-types'

export const PIPELINE_FINDING_PAYLOAD_MAX = 4000

type PipelineRiskEvidence =
  | { level: 'unclassified'; cause?: 'policy' | 'diff' }
  | {
      level: 'L2'
      fileCount: number
      reviewCount: number
      findings: { path: string; reason: string }[]
    }

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

export function bounded(text: string): { detail: string; truncated: boolean } {
  const trimmed = text.trim()
  return trimmed.length > PIPELINE_FINDING_PAYLOAD_MAX
    ? { detail: `${trimmed.slice(0, PIPELINE_FINDING_PAYLOAD_MAX)}…`, truncated: true }
    : { detail: trimmed, truncated: false }
}

/** Risk is optional evidence: newer hosts record it, older runs simply omit it. */
function regressionRisk(regression: RegressionEvidence | undefined): unknown {
  return regression && 'risk' in regression ? regression.risk : undefined
}

function recordedRisk(visit: PipelineVisit): PipelineRiskEvidence | undefined {
  const risk = regressionRisk(visit.test?.regression)
  if (!isRecord(risk) || typeof risk.level !== 'string') {
    return undefined
  }
  if (risk.level === 'unclassified') {
    return {
      level: 'unclassified',
      ...(risk.cause === 'policy' || risk.cause === 'diff' ? { cause: risk.cause } : {})
    }
  }
  if (risk.level === 'L2') {
    const findings = Array.isArray(risk.findings)
      ? risk.findings.flatMap((item) =>
          isRecord(item) && typeof item.path === 'string' && typeof item.reason === 'string'
            ? [{ path: item.path, reason: item.reason }]
            : []
        )
      : []
    return {
      level: 'L2',
      fileCount: typeof risk.fileCount === 'number' ? risk.fileCount : findings.length,
      reviewCount: typeof risk.reviewCount === 'number' ? risk.reviewCount : findings.length,
      findings
    }
  }
  return undefined
}

export function recordedRiskFinding(
  visit: PipelineVisit,
  source: PipelineFindingSource,
  at: number | undefined
): PipelineFinding | undefined {
  const risk = recordedRisk(visit)
  if (!risk) {
    return undefined
  }
  if (risk.level === 'unclassified') {
    return {
      id: `${visit.taskId}:risk`,
      kind: 'risk',
      severity: 'info',
      detail: '',
      truncated: false,
      at,
      risk,
      source
    }
  }
  if (risk.level !== 'L2') {
    return undefined
  }
  return {
    id: `${visit.taskId}:risk`,
    kind: 'risk',
    severity: 'warning',
    detail: '',
    truncated: false,
    at,
    risk: {
      level: 'L2',
      fileCount: risk.fileCount,
      reviewCount: risk.reviewCount,
      paths: risk.findings
    },
    location: risk.findings[0] ? { path: risk.findings[0].path, line: 1 } : undefined,
    source
  }
}
