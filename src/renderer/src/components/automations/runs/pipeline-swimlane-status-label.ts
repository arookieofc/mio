import type { Translate } from '@/i18n/use-translate'
import type { PipelineSwimlaneBlock } from './pipeline-handoff-swimlanes-model'

export function pipelineSwimlaneStatusLabel(
  t: Translate,
  block: Pick<PipelineSwimlaneBlock, 'status' | 'hold'>
): string {
  switch (block.status) {
    case 'pending':
      return t('automations.pipeline.swimlanes.status.pending', 'Waiting for a route')
    case 'ready':
      return t('automations.pipeline.ready', 'Ready to start')
    case 'working':
      return t('automations.pipeline.current.working', 'Worker running')
    case 'held':
      return block.hold
        ? t('automations.pipeline.held', 'Waiting for input · {{reason}}', {
            reason: block.hold
          })
        : t('automations.pipeline.swimlanes.status.held', 'Held')
    case 'approved-waiting':
      return t('automations.pipeline.swimlanes.status.approvedWaiting', 'Approved · awaiting route')
    case 'rejected':
      return t('automations.pipeline.swimlanes.status.rejected', 'Rejected')
    case 'completed':
      return t('bots.activity.completed', 'Completed')
    case 'failed':
      return t('auto.components.automations.automationPageParts.runStatusDispatchFailed', 'Failed')
  }
}

/** One short word for the SVG block; keep it under 9 characters so the gate badge never overlaps it. */
export function pipelineSwimlaneCompactStatusLabel(
  t: Translate,
  block: Pick<PipelineSwimlaneBlock, 'status'>
): string {
  switch (block.status) {
    case 'pending':
      return t('automations.pipeline.swimlanes.compact.pending', 'Waiting')
    case 'ready':
      return t('automations.pipeline.swimlanes.compact.ready', 'Ready')
    case 'working':
      return t('automations.pipeline.swimlanes.compact.working', 'Running')
    case 'held':
      return t('automations.pipeline.swimlanes.compact.held', 'Held')
    case 'approved-waiting':
      return t('automations.pipeline.swimlanes.compact.approved', 'Approved')
    case 'rejected':
      return t('automations.pipeline.swimlanes.compact.rejected', 'Rejected')
    case 'completed':
      return t('automations.pipeline.swimlanes.compact.completed', 'Completed')
    case 'failed':
      return t('automations.pipeline.swimlanes.compact.failed', 'Failed')
  }
}
