import { Button } from '@/components/ui/button'
import { useTranslate } from '@/i18n/use-translate'
import { openAppHttpLinkFromAnchor } from '@/lib/browser/navigation/app-http-link-open'
import type { GitHubWorkflowEvidence } from '../../../../../shared/automations/github-workflow-gate'

export function GitHubWorkflowRunEvidence({
  evidence,
  approval
}: {
  evidence: GitHubWorkflowEvidence
  approval?: {
    recheck?: () => void
    busy: boolean
    report?: string | null
    checks?: GitHubWorkflowEvidence
  }
}): React.JSX.Element {
  const t = useTranslate()
  const source = approval?.checks ?? evidence
  const checks = source.kind === 'checks' ? source.checks : []
  const status = {
    passed: t('automations.pipeline.github.passed', 'Required checks passed'),
    failed: t('automations.pipeline.github.failed', 'Required checks failed'),
    pending: t('automations.pipeline.github.pending', 'Checks pending'),
    merged: t('automations.pipeline.github.merged', 'Pull request merged'),
    changed: t('automations.pipeline.github.changed', 'Pull request changed')
  }
  return (
    <div className="flex min-w-0 flex-col gap-2 rounded-md border border-border p-3 text-sm">
      <p className="font-medium">
        {approval || (evidence.kind === 'merge' && evidence.state === 'pending')
          ? t('automations.pipeline.github.review', 'Waiting for merge review')
          : status[evidence.state]}
      </p>
      <p className="break-all font-mono text-xs text-muted-foreground">
        #{evidence.number} · {evidence.base} · {evidence.headSha.slice(0, 12)}
      </p>
      {approval?.report && (
        <p className="whitespace-pre-wrap break-words text-xs text-muted-foreground">
          {approval.report.slice(0, 2000)}
        </p>
      )}
      {checks.length > 0 && (
        <ul className="grid gap-1 text-xs">
          {checks.map((check) => (
            <li key={check.name} className="break-words">
              {check.url ? (
                <a
                  className="text-primary underline-offset-4 hover:underline"
                  href={check.url}
                  target="_blank"
                  rel="noreferrer"
                  onClick={openAppHttpLinkFromAnchor}
                >
                  {check.name}
                </a>
              ) : (
                check.name
              )}
              {' · '}
              <span className="text-muted-foreground">{status[check.state]}</span>
            </li>
          ))}
        </ul>
      )}
      {evidence.kind === 'merge' && evidence.state === 'merged' && (
        <p className="break-all font-mono text-xs text-muted-foreground">{evidence.mergeSha}</p>
      )}
      <div className="flex flex-wrap gap-2">
        <Button asChild size="sm" variant={approval ? 'default' : 'outline'}>
          <a
            href={evidence.url}
            target="_blank"
            rel="noreferrer"
            onClick={openAppHttpLinkFromAnchor}
          >
            {t('automations.pipeline.github.open', 'Open pull request')}
          </a>
        </Button>
        {approval?.recheck && (
          <Button size="sm" variant="outline" disabled={approval.busy} onClick={approval.recheck}>
            {t('automations.pipeline.github.recheck', 'Recheck merge')}
          </Button>
        )}
      </div>
    </div>
  )
}
