import { useState } from 'react'
import { ChevronRight, CircleAlert, Clock, Hourglass, Minus, Wrench } from 'lucide-react'
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible'
import { formatUiNarrowDuration } from '@/i18n/relative-time-format'
import { useIntlLocale, useTranslate, type Translate } from '@/i18n/use-translate'
import { openAppHttpLinkFromAnchor } from '@/lib/browser/navigation/app-http-link-open'
import { cn } from '@/lib/class-names'
import type { PipelineFailureEvidence, PipelineTimeSplit } from './pipeline-visit-diagnostics-model'

type Category = keyof PipelineTimeSplit['totals']

export function PipelineTimeSplitBar({ split }: { split: PipelineTimeSplit }) {
  const t = useTranslate()
  const locale = useIntlLocale()
  const [selected, setSelected] = useState<Category>()
  const title =
    split.scope === 'visit'
      ? t('automations.pipeline.split.title', 'Visit wall-clock split')
      : t('automations.pipeline.split.test', 'Recorded test time')
  const duration = (milliseconds: number) =>
    formatUiNarrowDuration(milliseconds / 1000, 'second', locale)
  const categories = [
    {
      id: 'working',
      label: t('automations.pipeline.split.working', 'Working'),
      tone: 'bg-foreground',
      Icon: Clock
    },
    {
      id: 'tool',
      label: t('automations.pipeline.split.tool', 'Tools'),
      tone: 'bg-muted-foreground',
      Icon: Wrench
    },
    {
      id: 'waiting',
      label: t('automations.pipeline.split.waiting', 'Approval / waiting'),
      tone: 'bg-border',
      Icon: Hourglass
    },
    {
      id: 'unattributed',
      label: t('automations.pipeline.split.unattributed', 'Unattributed'),
      tone: 'bg-muted',
      Icon: Minus
    }
  ] as const
  return (
    <section aria-label={title} className="grid gap-2">
      <header className="flex flex-wrap justify-between gap-x-2 text-xs">
        <h5 className="font-medium">{title}</h5>
        <span className="font-mono tabular-nums text-muted-foreground">
          {duration(split.totalMs)}
        </span>
      </header>
      <div
        aria-hidden="true"
        className="flex h-2.5 overflow-hidden rounded-full border border-border bg-background"
      >
        {categories
          .filter(({ id }) => split.totals[id] > 0)
          .map(({ id, tone }) => (
            <div
              key={id}
              className={cn(
                tone,
                'transition-opacity motion-reduce:transition-none',
                selected && selected !== id && 'opacity-30'
              )}
              style={{ width: `${(100 * split.totals[id]) / split.totalMs}%` }}
            />
          ))}
      </div>
      <ul className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,10rem),1fr))] gap-1">
        {categories.map(({ id, label, tone, Icon }) => (
          <li key={id}>
            <button
              type="button"
              aria-pressed={selected === id}
              className="flex min-h-7 w-full cursor-pointer items-center gap-1.5 rounded-md px-1.5 py-1 text-left text-xs transition-colors hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring aria-pressed:bg-accent pointer-coarse:min-h-11 motion-reduce:transition-none"
              onClick={() => setSelected(selected === id ? undefined : id)}
            >
              <Icon aria-hidden="true" className="size-3 shrink-0 text-muted-foreground" />
              <span>{label}</span>
              <span className="ml-auto flex items-center gap-1.5 text-right font-mono tabular-nums">
                {duration(split.totals[id])}
                <span
                  aria-hidden="true"
                  className={cn('size-2 shrink-0 rounded-full border border-border', tone)}
                />
              </span>
            </button>
          </li>
        ))}
      </ul>
      {split.totals.unattributed > 0 && (
        <p className="text-xs text-muted-foreground">
          {t(
            'automations.pipeline.split.unsampled',
            'Unattributed time has no recorded activity interval.'
          )}
        </p>
      )}
    </section>
  )
}

type Signal = PipelineFailureEvidence['signals'][number]
type Artifact = Signal['artifacts'][number]

function signalLabel(t: Translate, signal: Signal) {
  switch (signal.kind) {
    case 'test-timeout':
      return t('automations.pipeline.failure.timeout', 'The test timed out')
    case 'test-error':
      return t('automations.pipeline.failure.testError', 'The test recorded an error')
    case 'test-incomplete':
      return t('automations.pipeline.test.incomplete', 'Test did not finish')
    case 'test-exit':
      return t('automations.pipeline.test.exit', 'Exit code {{code}}', { code: signal.code })
    case 'visit-limit':
      return t('automations.pipeline.limitReached', 'Route stopped at visit limit')
    case 'worker-report':
      return t('automations.pipeline.failure.worker', 'The task report may explain the failure')
    case 'github-check':
      return t('automations.pipeline.failure.check', '{{name}} failed', { name: signal.name })
    case 'github-checks':
      return t('automations.pipeline.github.failed', 'Required checks failed')
    case 'github-changed':
      return t('automations.pipeline.github.changed', 'Pull request changed')
  }
}

function EvidenceLink({ url, children }: { url: string; children: React.ReactNode }) {
  return (
    <a
      href={url}
      target="_blank"
      rel="noreferrer"
      className="font-medium underline underline-offset-4 focus-visible:outline-ring"
      onClick={openAppHttpLinkFromAnchor}
    >
      {children}
    </a>
  )
}

function RecordedArtifact({ artifact }: { artifact: Artifact }) {
  const t = useTranslate()
  const label = {
    command: t('automations.pipeline.failure.command', 'Command'),
    error: t('automations.pipeline.failure.error', 'Recorded error'),
    stderr: t('automations.pipeline.failure.stderr', 'Standard error'),
    stdout: t('automations.pipeline.failure.stdout', 'Standard output'),
    revision: t('automations.pipeline.failure.revision', 'Revision'),
    report: t('automations.pipeline.report', 'Task report'),
    routes: t('automations.pipeline.failure.routes', 'Rejected destinations'),
    'pull-request': t('automations.pipeline.github.open', 'Open pull request')
  }[artifact.kind]
  return (
    <li className="min-w-0">
      {artifact.kind === 'pull-request' ? (
        <EvidenceLink url={artifact.value}>{label}</EvidenceLink>
      ) : (
        <>
          <p className="text-muted-foreground">
            {label}
            {artifact.truncated && (
              <> · {t('automations.pipeline.failure.truncated', 'Truncated in the record')}</>
            )}
          </p>
          <pre className="scrollbar-sleek mt-1 max-h-40 overflow-auto whitespace-pre-wrap wrap-anywhere rounded-sm bg-muted px-2 py-1 font-mono">
            {artifact.value}
          </pre>
        </>
      )}
    </li>
  )
}

export function PipelineFailureEvidenceTree({ evidence }: { evidence: PipelineFailureEvidence }) {
  const t = useTranslate()
  return (
    <Collapsible className="min-w-0">
      <CollapsibleTrigger asChild>
        <button
          type="button"
          className="group flex min-h-8 w-full cursor-pointer items-center gap-2 rounded-md px-2.5 py-1 text-left text-xs font-medium hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring pointer-coarse:min-h-11"
        >
          <ChevronRight
            aria-hidden="true"
            className="size-3.5 shrink-0 transition-transform group-data-[state=open]:rotate-90 motion-reduce:transition-none"
          />
          <CircleAlert aria-hidden="true" className="size-3.5 shrink-0 text-destructive" />
          {t('automations.pipeline.failure.title', 'Observed failure')}
        </button>
      </CollapsibleTrigger>
      <CollapsibleContent>
        <div className="grid gap-2 px-2.5 pb-2.5 text-xs">
          {evidence.needsInspection && (
            <p className="text-muted-foreground">
              {t('automations.pipeline.failure.unknown', 'Cause unknown · needs inspection')}
            </p>
          )}
          {evidence.signals.length > 0 && (
            <ul className="grid gap-2">
              {evidence.signals.map((signal) => (
                <li
                  key={signal.kind === 'github-check' ? signal.name : signal.kind}
                  className="min-w-0 border-l border-border pl-2"
                >
                  <p className="text-muted-foreground">
                    {signal.kind === 'worker-report'
                      ? t('automations.pipeline.failure.candidate', 'Candidate signal')
                      : t('automations.pipeline.failure.confirmed', 'Confirmed signal')}
                  </p>
                  <p className="wrap-anywhere font-medium">
                    {signal.kind === 'github-check' && signal.url ? (
                      <EvidenceLink url={signal.url}>{signalLabel(t, signal)}</EvidenceLink>
                    ) : (
                      signalLabel(t, signal)
                    )}
                  </p>
                  {signal.artifacts.length > 0 && (
                    <Collapsible>
                      <CollapsibleTrigger asChild>
                        <button
                          type="button"
                          className="group flex min-h-7 cursor-pointer items-center gap-1 rounded-sm px-1 text-left text-xs text-muted-foreground hover:bg-accent focus-visible:outline-ring pointer-coarse:min-h-11"
                        >
                          <ChevronRight
                            aria-hidden="true"
                            className="size-3 shrink-0 transition-transform group-data-[state=open]:rotate-90 motion-reduce:transition-none"
                          />
                          {t('automations.pipeline.failure.artifacts', 'Recorded artifacts')}
                        </button>
                      </CollapsibleTrigger>
                      <CollapsibleContent>
                        <ul className="grid gap-2 pb-1">
                          {signal.artifacts.map((artifact) => (
                            <RecordedArtifact key={artifact.kind} artifact={artifact} />
                          ))}
                        </ul>
                      </CollapsibleContent>
                    </Collapsible>
                  )}
                </li>
              ))}
            </ul>
          )}
        </div>
      </CollapsibleContent>
    </Collapsible>
  )
}
