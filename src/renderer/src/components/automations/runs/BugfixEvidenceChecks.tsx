import {
  Check,
  ChevronDown,
  Circle,
  CircleAlert,
  CircleMinus,
  GitCommitHorizontal,
  Terminal
} from 'lucide-react'
import type { ReactNode } from 'react'
import { BugfixRiskEvidence } from './BugfixRiskEvidence'
import type { AutomationPrecheckResult } from '../../../../../shared/automations/history/automation-run'
import type { PipelineTestEvidence } from '../../../../../shared/automations/pipeline-runtime'
import type { BugfixRegression } from '../../../../../shared/automations/bugfix-regression'
import { didAutomationPrecheckPass } from '../../../../../shared/automations/launch/automation-precheck'
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible'
import { useIntlLocale, useTranslate } from '@/i18n/use-translate'
import { formatUiNarrowDuration } from '@/i18n/relative-time-format'
import { cn } from '@/lib/class-names'

function CommandOutput({ result }: { result: AutomationPrecheckResult }) {
  const t = useTranslate()
  return (
    <div className="min-w-0 overflow-hidden rounded-md border bg-muted/30">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b px-3 py-2 text-xs">
        <code className="min-w-0 break-all">{result.command}</code>
        <span className="text-muted-foreground">
          {result.exitCode === null
            ? t('automations.pipeline.test.incomplete', 'Test did not finish')
            : t('automations.pipeline.test.exit', 'Exit code {{code}}', { code: result.exitCode })}
        </span>
      </div>
      {(result.error || result.stdout || result.stderr) && (
        <pre className="scrollbar-sleek max-h-48 overflow-auto whitespace-pre-wrap break-all px-3 py-2 font-mono text-xs leading-relaxed">
          {[result.error, result.stdout, result.stderr].filter(Boolean).join('\n')}
        </pre>
      )}
    </div>
  )
}

type CheckState = 'reproduced' | 'passed' | 'failed' | 'pending'
const appearance = {
  reproduced: { icon: CircleMinus, color: 'bg-destructive/10 text-destructive' },
  passed: { icon: Check, color: 'bg-status-success-background text-status-success' },
  failed: { icon: CircleAlert, color: 'bg-status-warning-background text-status-warning-text' },
  pending: { icon: Circle, color: 'bg-muted text-muted-foreground' }
} as const

function EvidenceRow({
  title,
  summary,
  state,
  sha,
  result,
  children
}: {
  title: string
  summary?: string
  state: CheckState
  sha?: string
  result?: AutomationPrecheckResult
  children?: ReactNode
}) {
  const intlLocale = useIntlLocale()
  const { icon: Icon, color } = appearance[state]
  const expandable = Boolean(result || sha || children)
  const row = (
    <>
      <span
        aria-hidden="true"
        className={cn('flex size-7 shrink-0 items-center justify-center rounded-full', color)}
      >
        <Icon className="size-4" />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-semibold text-foreground">{title}</span>
        {summary && (
          <code className="mt-1 block break-all font-mono text-xs font-normal leading-relaxed text-muted-foreground">
            {summary}
          </code>
        )}
      </span>
      <span className="flex shrink-0 items-center gap-2 self-start text-xs font-normal text-muted-foreground">
        {sha ? (
          <span className="flex items-center gap-1 rounded border bg-card px-1.5 py-0.5 font-mono">
            <GitCommitHorizontal aria-hidden="true" className="size-3.5" />
            {sha.slice(0, 8)}
          </span>
        ) : (
          result && (
            <span className="py-0.5 tabular-nums">
              {formatUiNarrowDuration(Math.round(result.durationMs / 1000), 'second', intlLocale)}
            </span>
          )
        )}
        {expandable && (
          <ChevronDown aria-hidden="true" className="size-3.5 group-data-[state=open]:rotate-180" />
        )}
      </span>
    </>
  )
  if (!expandable) {
    return <div className="flex items-start gap-3 px-3 py-3">{row}</div>
  }
  return (
    <Collapsible>
      <CollapsibleTrigger variant="row">
        <span className="flex w-full items-start gap-3 px-3 py-1">{row}</span>
      </CollapsibleTrigger>
      <CollapsibleContent>
        <div className="space-y-2 px-3 pb-3">
          {sha && (
            <code className="block break-all font-mono text-xs text-muted-foreground">{sha}</code>
          )}
          {result && <CommandOutput result={result} />}
          {children}
        </div>
      </CollapsibleContent>
    </Collapsible>
  )
}

export function BugfixEvidenceChecks({
  spec,
  red,
  green,
  showPending
}: {
  spec: BugfixRegression
  red?: PipelineTestEvidence
  green?: PipelineTestEvidence
  showPending: boolean
}) {
  const t = useTranslate()
  const verified = green?.regression
  const project = verified?.verification
  const replay = verified?.baselineProbe
  const changes = verified?.changeSummary
  return (
    <div className="min-w-0 px-4 py-4 @xl:px-5">
      <div className="mb-2 flex min-w-0 items-start gap-2 border-b px-1 pb-3">
        <Terminal aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
        <div className="min-w-0">
          <h4 className="text-2xs font-semibold uppercase tracking-wider text-muted-foreground">
            {t('automations.regression.regressionCheck', 'Regression check')}
          </h4>
          <code className="mt-1 block break-all font-mono text-xs">{spec.command}</code>
        </div>
      </div>
      <div className="divide-y divide-border">
        {(red || showPending) && (
          <EvidenceRow
            title={
              red?.headSha
                ? t('automations.regression.reproduced', 'Defect reproduced')
                : red
                  ? t('automations.regression.unconfirmed', 'Reproduction unconfirmed')
                  : t('automations.regression.awaitingRed', 'Awaiting reproduction')
            }
            state={red?.headSha ? 'reproduced' : red ? 'failed' : 'pending'}
            summary={red?.headSha ? spec.failure : (red?.error ?? undefined)}
            sha={red?.regression?.checkedSha}
            result={red?.regression?.probe}
          />
        )}
        {(green || showPending) && (
          <EvidenceRow
            title={
              green?.headSha
                ? t('automations.regression.verified', 'Fix verified')
                : green
                  ? t('automations.regression.unverified', 'Fix unverified')
                  : t('automations.regression.awaitingFix', 'Awaiting fix verification')
            }
            state={green?.headSha ? 'passed' : green ? 'failed' : 'pending'}
            summary={green?.headSha ? spec.success : (green?.error ?? undefined)}
            sha={verified?.checkedSha}
            result={verified?.probe}
          >
            {replay || changes ? (
              <>
                {replay && (
                  <div className="space-y-1">
                    <p className="text-xs font-medium">
                      {t(
                        'automations.regression.replay',
                        'Revised check on original implementation'
                      )}
                    </p>
                    <CommandOutput result={replay} />
                  </div>
                )}
                {changes && (
                  <div className="space-y-1">
                    <p className="text-xs font-medium">
                      {t('automations.regression.changes', 'Candidate changes')}
                    </p>
                    <pre className="whitespace-pre-wrap break-all font-mono text-xs">{changes}</pre>
                  </div>
                )}
              </>
            ) : undefined}
          </EvidenceRow>
        )}
        {project && (
          <EvidenceRow
            title={
              didAutomationPrecheckPass(project)
                ? t('automations.regression.projectPassed', 'Project checks passed')
                : t('automations.regression.projectFailed', 'Project checks failed')
            }
            summary={project.command}
            state={didAutomationPrecheckPass(project) ? 'passed' : 'failed'}
            result={project}
          />
        )}
        {green?.headSha && verified?.risk && <BugfixRiskEvidence risk={verified.risk} />}
      </div>
    </div>
  )
}
