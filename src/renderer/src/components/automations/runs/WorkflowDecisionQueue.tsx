import { Button } from '@/components/ui/button'
import { useTranslate } from '@/i18n/use-translate'
import type { AutomationRunsDashboardEntry } from './automation-runs-dashboard-model'

export function WorkflowDecisionQueue({
  entries,
  onOpenRun,
  showAll
}: {
  entries: readonly AutomationRunsDashboardEntry[]
  onOpenRun(entry: AutomationRunsDashboardEntry): void
  showAll(): void
}) {
  const t = useTranslate()
  const queue = entries.filter((entry) => entry.run.workflowSummary?.decision)
  const first =
    queue.findLast((entry) => entry.run.workflowSummary?.decision?.kind !== 'stopped') ?? queue[0]
  const decision = first?.run.workflowSummary?.decision
  if (!first || !decision) {
    return null
  }
  const labels = {
    review: t('automations.pipeline.queue.review', 'Review the pull request'),
    'ready-pr': t('automations.pipeline.queue.readyPr', 'Mark the pull request ready'),
    input: t('automations.pipeline.queue.input', 'Answer the coordinator'),
    stopped: t('automations.pipeline.queue.stopped', 'Review the stopped run')
  }
  return (
    <section className="flex flex-wrap items-center justify-between gap-3 rounded-lg border bg-card p-3 text-card-foreground">
      <div className="min-w-0 space-y-1">
        <h3 className="text-sm font-semibold">{labels[decision.kind]}</h3>
        <p className="break-words text-xs text-muted-foreground">
          {first.run.title}
          {decision.node && ` · ${decision.node}`}
        </p>
      </div>
      <div className="flex flex-wrap gap-2">
        {queue.length > 1 && (
          <Button variant="ghost" size="sm" onClick={showAll}>
            {t('automations.pipeline.queue.view', 'View {{count}} decisions', {
              count: queue.length
            })}
          </Button>
        )}
        <Button variant="outline" size="sm" onClick={() => onOpenRun(first)}>
          {t('auto.components.sidebar.WorktreeCardMeta.openAutomationRun', 'Open run')}
        </Button>
      </div>
    </section>
  )
}
