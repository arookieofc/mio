import { z } from 'zod'
import { lazyZodSchema } from '../../../../../shared/schema/lazy-zod-schema'
import {
  WorkerApprovalPayloadSchema,
  type WorkerApprovalPayload
} from '../../../../../shared/orchestration/approvals/worker-approval-payload'
import { stopReportId } from '../turn-stops/worker-stop-report-id'

export type ApprovalReportKind = 'open' | 'closed' | 'refined'

export function approvalReportId(
  dispatchId: string,
  approvalId: string,
  kind: ApprovalReportKind
): string {
  return stopReportId(dispatchId, `approval:${approvalId}${kind === 'open' ? '' : `:${kind}`}`)
}

const Carrier = lazyZodSchema(() => z.object({ approval: WorkerApprovalPayloadSchema }))

/** The approval a stored row carries, when Mio's own report wrote it; null for anything else. */
export function readApprovalReport(row: {
  id: string
  payload: string | null
}): WorkerApprovalPayload | null {
  const carried = Carrier.safeParse(parseJson(row.payload))
  if (!carried.success) {
    return null
  }
  const { approval } = carried.data
  const own = (['open', 'closed', 'refined'] as const).some(
    (kind) => approvalReportId(approval.worker.dispatchId, approval.approvalId, kind) === row.id
  )
  return own ? approval : null
}

function parseJson(text: string | null): unknown {
  try {
    return text ? JSON.parse(text) : null
  } catch {
    return null
  }
}
