import { useTranslate } from '@/i18n/use-translate'
import {
  formatMioSessionAddress,
  isMioSessionId
} from '../../../../../shared/agent-session/identity/mio-session-address'
import type { RuntimeClientTarget } from '../../../../../shared/remote-runtime/host-catalog/runtime-client-target'
import { NativeChatWorkerApprovalReceipt } from '@/components/native-chat/worker-approvals/NativeChatWorkerApprovals'
import { useNativeChatWorkerApprovalReceipts } from '@/components/native-chat/worker-approvals/native-chat-worker-approval-feed'

export function PipelineRunApprovalHistory({
  sessionId,
  taskIds,
  target
}: {
  sessionId: string
  taskIds: ReadonlySet<string>
  target: RuntimeClientTarget
}) {
  const t = useTranslate()
  const receipts = useNativeChatWorkerApprovalReceipts(
    target,
    isMioSessionId(sessionId) ? formatMioSessionAddress(sessionId) : null
  ).filter(({ approval }) => taskIds.has(approval.worker.taskId))
  if (!receipts.length) {
    return null
  }
  return (
    <details className="grid gap-2 rounded-md border p-3">
      <summary className="cursor-pointer text-sm font-medium focus-visible:outline-ring">
        {t('automations.pipeline.workerJournal.receipts', 'Worker approval history')}
      </summary>
      <ul className="mt-2 grid gap-2">
        {receipts.toReversed().map((entry) => (
          <li key={`${entry.approval.worker.dispatchId}:${entry.approval.approvalId}`}>
            <NativeChatWorkerApprovalReceipt entry={entry} target={target} />
          </li>
        ))}
      </ul>
    </details>
  )
}
