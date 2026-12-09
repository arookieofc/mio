import { useState } from 'react'
import { Copy, FileDiff, Search, ShieldCheck, Wrench } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from '@/components/ui/select'
import { useIntlLocale, useTranslate, type Translate } from '@/i18n/use-translate'
import { cn } from '@/lib/class-names'
import { copyTextWithToast } from '@/components/clipboard/copy-text-with-toast'
import type { AgentJournalRenderItem } from '../../../../../shared/agent-session/journal/agent-session-journal-types'
import { formatAutomationDateTime } from '../automation-page-parts'
import {
  buildPipelineEvidenceEntries,
  filterPipelineEvidence,
  resolveActivePipelineEvidence,
  type PipelineEvidenceEntry,
  type PipelineEvidenceFilterKind,
  type PipelineEvidenceKind,
  type PipelineEvidenceStatus
} from './pipeline-worker-evidence-model'

function kindLabel(t: Translate, kind: PipelineEvidenceFilterKind): string {
  switch (kind) {
    case 'all':
      return t('automations.pipeline.evidence.kindFilter.all', 'All')
    case 'tool-call':
      return t('automations.pipeline.evidence.kindFilter.tools', 'Tools')
    case 'diff':
      return t('automations.pipeline.evidence.kindFilter.diffs', 'Files/Diffs')
    case 'approval':
      return t('automations.pipeline.evidence.kindFilter.approvals', 'Approvals')
  }
}

const KIND_ICONS: Record<PipelineEvidenceKind, typeof Search> = {
  'tool-call': Wrench,
  diff: FileDiff,
  approval: ShieldCheck
}

const STATUS_FILTERS: readonly PipelineEvidenceStatus[] = [
  'running',
  'completed',
  'failed',
  'pending',
  'resolved',
  'cancelled'
]

function isPipelineEvidenceStatusFilter(value: string): value is PipelineEvidenceStatus | 'all' {
  return value === 'all' || STATUS_FILTERS.some((status) => status === value)
}

function statusLabel(t: Translate, status: PipelineEvidenceStatus): string {
  switch (status) {
    case 'running':
      return t('automations.pipeline.current.working', 'Worker running')
    case 'completed':
      return t('bots.activity.completed', 'Completed')
    case 'failed':
      return t('auto.components.automations.automationPageParts.runStatusDispatchFailed', 'Failed')
    case 'pending':
      return t('automations.pipeline.current.approval', 'Approval requested')
    case 'resolved':
      return t('automations.pipeline.workerJournal.resolved', 'Approval resolved')
    case 'cancelled':
      return t('automations.pipeline.workerJournal.cancelled', 'Approval cancelled')
  }
}

function copyText(entry: PipelineEvidenceEntry): string {
  const parts = [entry.title]
  if (entry.detail) {
    parts.push(entry.detail)
  }
  if (entry.preview) {
    parts.push(entry.preview)
  }
  return parts.join('\n\n')
}

export function PipelineEvidenceFinder({
  items,
  startedAt,
  before,
  audit
}: {
  items: readonly AgentJournalRenderItem[]
  startedAt: number
  before?: number
  audit?: boolean
}) {
  const t = useTranslate()
  const locale = useIntlLocale()
  const entries = buildPipelineEvidenceEntries(items, { startedAt, before, audit })
  const [query, setQuery] = useState('')
  const [kind, setKind] = useState<PipelineEvidenceFilterKind>('all')
  const [status, setStatus] = useState<PipelineEvidenceStatus | 'all'>('all')
  const [activeId, setActiveId] = useState<string>()
  const matches = filterPipelineEvidence(entries, { query, kind, status })
  const activeEntry = resolveActivePipelineEvidence(matches, activeId)
  const statuses = STATUS_FILTERS.filter((value) => entries.some((entry) => entry.status === value))
  const move = (delta: 1 | -1) => {
    if (!matches.length) {
      return
    }
    const index = Math.max(
      0,
      matches.findIndex((entry) => entry.id === activeEntry?.id)
    )
    const next = matches[(index + delta + matches.length) % matches.length]
    if (next) {
      setActiveId(next.id)
    }
  }
  return (
    <section className="@container grid min-w-0 gap-2" data-slot="pipeline-evidence-finder">
      <div className="flex flex-wrap items-center gap-2">
        <div className="relative min-w-40 flex-1">
          <Search className="pointer-events-none absolute top-1/2 left-2 z-10 size-3.5 -translate-y-1/2 text-muted-foreground" />
          <Input
            type="search"
            density="row"
            value={query}
            inset="leadingIcon"
            aria-label={t('automations.pipeline.evidence.search', 'Search worker evidence')}
            placeholder={t(
              'automations.pipeline.evidence.searchPlaceholder',
              'Search tools, files and approvals…'
            )}
            onChange={(event) => {
              setQuery(event.target.value)
              setActiveId(undefined)
            }}
          />
        </div>
        <div
          className="inline-flex items-center rounded-lg border border-border/50 bg-muted/70 p-0.5"
          role="group"
          aria-label={t('automations.pipeline.evidence.kindLabel', 'Evidence kind')}
        >
          {(['all', 'tool-call', 'diff', 'approval'] as const).map((option) => (
            <button
              key={option}
              type="button"
              className={cn(
                'inline-flex h-6 items-center rounded-md px-2 text-xs whitespace-nowrap transition-colors focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none motion-reduce:transition-none',
                kind === option
                  ? 'bg-background font-medium text-foreground shadow-xs'
                  : 'text-muted-foreground hover:text-foreground'
              )}
              aria-pressed={kind === option}
              onClick={() => {
                setKind(option)
                setActiveId(undefined)
              }}
            >
              {kindLabel(t, option)}
            </button>
          ))}
        </div>
        {statuses.length > 1 && (
          <div className="[&_[data-slot=select-trigger]]:h-7">
            <Select
              value={status}
              onValueChange={(next) => {
                if (isPipelineEvidenceStatusFilter(next)) {
                  setStatus(next)
                }
                setActiveId(undefined)
              }}
            >
              <SelectTrigger density="compact">
                <SelectValue
                  aria-label={t('automations.pipeline.evidence.status', 'Evidence status')}
                />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="all">
                  {t('automations.pipeline.evidence.statusAll', 'Any status')}
                </SelectItem>
                {statuses.map((value) => (
                  <SelectItem key={value} value={value}>
                    {statusLabel(t, value)}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        )}
      </div>
      <div className="overflow-hidden rounded-xl border border-border/70 bg-card shadow-xs">
        {matches.length ? (
          <div className="grid divide-y divide-border/60 @md:grid-cols-[minmax(0,1fr)_minmax(17rem,0.9fr)] @md:divide-x @md:divide-y-0">
            <ul
              tabIndex={0}
              role="listbox"
              aria-label={t('automations.pipeline.evidence.results', 'Matching evidence')}
              aria-activedescendant={activeEntry ? `evidence-${activeEntry.id}` : undefined}
              className="grid max-h-72 content-start overflow-y-auto scrollbar-sleek py-1 focus-visible:ring-[3px] focus-visible:ring-ring/50 focus-visible:outline-none"
              onKeyDown={(event) => {
                if (event.target !== event.currentTarget) {
                  return
                }
                if (event.key === 'ArrowDown') {
                  event.preventDefault()
                  move(1)
                } else if (event.key === 'ArrowUp') {
                  event.preventDefault()
                  move(-1)
                } else if (event.key === 'Enter' && activeEntry) {
                  event.preventDefault()
                  void copyTextWithToast(
                    copyText(activeEntry),
                    t('automations.pipeline.evidence.copied', 'Evidence copied.'),
                    t('automations.pipeline.evidence.copyFailed', 'Could not copy the evidence.')
                  )
                } else if (event.key === 'Escape') {
                  setActiveId(undefined)
                }
              }}
            >
              {matches.map((entry, index) => {
                const Icon = KIND_ICONS[entry.kind]
                const active = entry.id === activeEntry?.id
                return (
                  <li
                    key={entry.id}
                    id={`evidence-${entry.id}`}
                    role="option"
                    aria-selected={active}
                    data-evidence-index={index}
                    className={cn(
                      'flex cursor-pointer items-start gap-2 px-2.5 py-1.5 text-xs transition-colors motion-reduce:transition-none',
                      active ? 'bg-accent/70 text-accent-foreground' : 'hover:bg-accent/60'
                    )}
                    onClick={() => setActiveId(entry.id)}
                  >
                    <span className="mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-md border border-border/50 bg-muted/60">
                      <Icon className="size-3.5 text-muted-foreground" />
                    </span>
                    <span className="grid min-w-0 flex-1 gap-0.5">
                      <span className="flex min-w-0 items-baseline gap-2">
                        <span className="min-w-0 flex-1 truncate font-medium">{entry.title}</span>
                        <time className="shrink-0 text-[10.5px] text-muted-foreground tabular-nums">
                          {formatAutomationDateTime(entry.timestamp, t, locale)}
                        </time>
                      </span>
                      {entry.detail && (
                        <span className="line-clamp-1 font-mono text-[11px] text-muted-foreground">
                          {entry.detail}
                        </span>
                      )}
                    </span>
                  </li>
                )
              })}
            </ul>
            {activeEntry && (
              <div className="grid min-w-0 content-start gap-2 bg-muted/20 p-3 text-xs">
                <div className="flex items-start justify-between gap-2">
                  <div className="grid min-w-0 gap-0.5">
                    <p className="line-clamp-1 font-medium text-foreground">{activeEntry.title}</p>
                    <p className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
                      <span className="size-1.5 rounded-full bg-muted-foreground/60" />
                      {statusLabel(t, activeEntry.status)}
                      <span className="text-border">·</span>
                      <span className="tabular-nums">
                        {formatAutomationDateTime(activeEntry.timestamp, t, locale)}
                      </span>
                    </p>
                  </div>
                  <Button
                    size="icon-xs"
                    variant="ghost"
                    aria-label={t('automations.pipeline.evidence.copy', 'Copy evidence')}
                    onClick={() =>
                      void copyTextWithToast(
                        copyText(activeEntry),
                        t('automations.pipeline.evidence.copied', 'Evidence copied.'),
                        t(
                          'automations.pipeline.evidence.copyFailed',
                          'Could not copy the evidence.'
                        )
                      )
                    }
                  >
                    <Copy className="size-3.5" />
                  </Button>
                </div>
                {activeEntry.detail && (
                  <p className="font-mono text-[11px] break-words text-muted-foreground">
                    {activeEntry.detail}
                  </p>
                )}
                {activeEntry.preview ? (
                  <pre className="scrollbar-sleek max-h-52 overflow-auto rounded-lg border border-border/50 bg-background p-2 font-mono leading-relaxed break-words whitespace-pre-wrap">
                    {activeEntry.preview}
                  </pre>
                ) : (
                  <p className="text-muted-foreground">
                    {t(
                      'automations.pipeline.evidence.noPreview',
                      'No payload recorded for this entry.'
                    )}
                  </p>
                )}
              </div>
            )}
          </div>
        ) : (
          <p className="px-3 py-3 text-xs text-muted-foreground" role="status">
            {entries.length
              ? t('automations.pipeline.evidence.noMatches', 'No evidence matches these filters.')
              : t('automations.pipeline.evidence.empty', 'No evidence on this page.')}
          </p>
        )}
      </div>
    </section>
  )
}
