import { useState } from 'react'
import { ChevronRight, CircleAlert, FileCode, Info, ShieldAlert, TriangleAlert } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible'
import { useTranslate, type Translate } from '@/i18n/use-translate'
import { openAppHttpLinkFromAnchor } from '@/lib/browser/navigation/app-http-link-open'
import { cn } from '@/lib/class-names'
import {
  openEditorSource,
  type EditorSourceWorkspace
} from '@/lib/editor/file-operations/editor-source-location'
import { useAppStore } from '@/store/index'
import { toRuntimeExecutionHostId } from '../../../../../shared/execution-host/execution-host'
import { resolveRuntimePath } from '../../../../../shared/file-access/cross-platform-path'
import type { PipelineRuntimeTarget } from '../../../../../shared/automations/pipeline-runtime'
import type { RuntimeClientTarget } from '../../../../../shared/remote-runtime/host-catalog/runtime-client-target'
import { formatAutomationDateTime } from '../automation-page-parts'
import {
  filterPipelineFindings,
  pipelineFindingCounts,
  pipelineFindingWorkspacePath,
  type PipelineFinding,
  type PipelineFindingSeverity
} from './pipeline-findings-model'

const SEVERITY_ORDER = ['all', 'error', 'warning', 'info'] as const
type SeverityFilter = (typeof SEVERITY_ORDER)[number]

const SEVERITY_STYLE: Record<PipelineFindingSeverity, { Icon: typeof Info; tone: string }> = {
  error: { Icon: CircleAlert, tone: 'text-destructive' },
  warning: { Icon: TriangleAlert, tone: 'text-status-warning-text' },
  info: { Icon: Info, tone: 'text-muted-foreground' }
}

/** The run's own workspace, only when the host recorded both a root and a workspace id. */
export function pipelineFindingsWorkspace(
  runtimeTarget: PipelineRuntimeTarget | undefined,
  target: RuntimeClientTarget
): EditorSourceWorkspace | undefined {
  return runtimeTarget?.workspaceId && runtimeTarget.cwd
    ? { worktreeId: runtimeTarget.workspaceId, root: runtimeTarget.cwd, target }
    : undefined
}

function severityLabel(t: Translate, severity: SeverityFilter): string {
  switch (severity) {
    case 'all':
      return t('automations.pipeline.findings.filter.all', 'All')
    case 'error':
      return t('automations.pipeline.findings.filter.error', 'Error')
    case 'warning':
      return t('automations.pipeline.findings.filter.warning', 'Warning')
    case 'info':
      return t('automations.pipeline.findings.filter.info', 'Info')
  }
}

function findingTitle(t: Translate, finding: PipelineFinding): string {
  switch (finding.kind) {
    case 'test-failed':
      return finding.timedOut
        ? t('automations.pipeline.findings.timedOut', 'Test timed out')
        : finding.exitCode !== null && finding.exitCode !== undefined
          ? t('automations.pipeline.findings.testExit', 'Test failed · exit {{code}}', {
              code: finding.exitCode
            })
          : t('automations.pipeline.findings.testFailed', 'Test failed')
    case 'github-check':
      return finding.checkName
        ? t('automations.pipeline.findings.checkFailed', '{{name}} failed', {
            name: finding.checkName
          })
        : t('automations.pipeline.github.failed', 'Required checks failed')
    case 'github-changed':
      return t('automations.pipeline.github.changed', 'Pull request changed')
    case 'visit-limit':
      return t('automations.pipeline.limitReached', 'Route stopped at visit limit')
    case 'hold':
      return t('automations.pipeline.findings.held', 'Run held')
    case 'worker-report':
      return t('automations.pipeline.findings.workerReport', 'Worker report')
    case 'risk':
      return finding.risk?.level === 'L2'
        ? t('automations.pipeline.findings.riskReview', '{{count}} paths need review', {
            count: finding.risk.reviewCount
          })
        : t('automations.pipeline.findings.riskUnclassified', 'Risk unclassified')
  }
}

function SeverityFilterPills({
  value,
  counts,
  onChange
}: {
  value: SeverityFilter
  counts: ReturnType<typeof pipelineFindingCounts>
  onChange: (value: SeverityFilter) => void
}) {
  const t = useTranslate()
  return (
    <div
      role="group"
      aria-label={t('automations.pipeline.findings.filterLabel', 'Filter findings by severity')}
      className="inline-flex w-fit shrink-0 items-center gap-0.5 rounded-md border border-border/50 bg-muted/70 p-0.5"
    >
      {SEVERITY_ORDER.map((severity) => {
        const active = severity === value
        return (
          <button
            key={severity}
            type="button"
            aria-pressed={active}
            onClick={() => onChange(severity)}
            className={cn(
              'inline-flex min-h-6 cursor-pointer items-center gap-1 rounded-md px-2 py-0.5 text-xs outline-none transition-colors focus-visible:ring-2 focus-visible:ring-ring motion-reduce:transition-none pointer-coarse:min-h-9',
              active
                ? 'bg-background font-medium text-foreground shadow-xs'
                : 'text-muted-foreground hover:text-foreground'
            )}
          >
            {severityLabel(t, severity)}
            <span className="font-mono tabular-nums opacity-70">{counts[severity]}</span>
          </button>
        )
      })}
    </div>
  )
}

function LocationText({
  finding,
  workspace
}: {
  finding: PipelineFinding
  workspace: EditorSourceWorkspace | undefined
}) {
  const t = useTranslate()
  const location = finding.location
  const executionHostId =
    workspace?.target.kind === 'environment'
      ? toRuntimeExecutionHostId(workspace.target.environmentId)
      : 'local'
  const knownRoot = useAppStore((state) =>
    workspace ? state.getKnownWorktreeById(workspace.worktreeId, executionHostId)?.path : undefined
  )
  if (!location) {
    return null
  }
  const label = `${location.path}:${location.line}`
  const inside = knownRoot ? pipelineFindingWorkspacePath(location, knownRoot) : null
  if (!workspace || !knownRoot || !inside) {
    return (
      <code className="font-mono text-xs text-muted-foreground" title={label}>
        {label}
      </code>
    )
  }
  return (
    <button
      type="button"
      className="inline-flex min-h-6 max-w-full cursor-pointer items-center gap-1 rounded-sm font-mono text-xs text-foreground underline-offset-2 hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring pointer-coarse:min-h-9"
      title={t('automations.pipeline.findings.openFile', 'Open {{location}}', { location: label })}
      onClick={() => {
        const verified = useAppStore
          .getState()
          .getKnownWorktreeById(workspace.worktreeId, executionHostId)?.path
        const path =
          verified === workspace.root ? pipelineFindingWorkspacePath(location, verified) : null
        if (path && verified) {
          openEditorSource(resolveRuntimePath(verified, path), location.line, 1, workspace)
        }
      }}
    >
      <FileCode aria-hidden="true" className="size-3.5 shrink-0 text-muted-foreground" />
      <span className="break-words">{label}</span>
    </button>
  )
}

function FindingDetail({ finding }: { finding: PipelineFinding }) {
  const t = useTranslate()
  if (finding.risk?.level === 'L2') {
    return (
      <div className="grid gap-1">
        <p className="text-xs text-muted-foreground">
          {t(
            'automations.pipeline.findings.riskScope',
            'Changed paths Mio could not classify as documentation or routine code.'
          )}
        </p>
        <ul className="grid gap-1">
          {finding.risk.paths.map(({ path, reason }) => (
            <li key={`${path}:${reason}`} className="flex flex-wrap items-baseline gap-x-2 text-xs">
              <code className="break-words font-mono">{path}</code>
              <span className="text-muted-foreground">{reason.replace(/-/g, ' ')}</span>
            </li>
          ))}
        </ul>
        {finding.risk.reviewCount > finding.risk.paths.length && (
          <p className="text-xs text-muted-foreground">
            {t('automations.pipeline.findings.riskMore', '{{count}} more paths need review', {
              count: finding.risk.reviewCount - finding.risk.paths.length
            })}
          </p>
        )}
      </div>
    )
  }
  if (finding.risk?.level === 'unclassified') {
    return (
      <p className="text-xs leading-relaxed text-muted-foreground">
        {finding.risk.cause === 'policy'
          ? t(
              'automations.pipeline.findings.riskPolicy',
              'Check protected_paths in the original pipeline.yaml before merging.'
            )
          : t(
              'automations.pipeline.findings.riskDiff',
              'Inspect the candidate diff before merging. Mio could not read all changed paths.'
            )}
      </p>
    )
  }
  if (finding.url) {
    return (
      <a
        href={finding.url}
        target="_blank"
        rel="noreferrer"
        className="text-xs font-medium underline underline-offset-4 focus-visible:outline-ring"
        onClick={openAppHttpLinkFromAnchor}
      >
        {t('automations.pipeline.github.open', 'Open pull request')}
      </a>
    )
  }
  if (!finding.detail) {
    return null
  }
  return (
    <pre className="scrollbar-sleek max-h-64 overflow-auto whitespace-pre-wrap break-words rounded-md bg-muted/60 p-2 font-mono text-xs leading-relaxed">
      {finding.detail}
    </pre>
  )
}

function FindingRow({
  finding,
  workspace,
  source
}: {
  finding: PipelineFinding
  workspace: EditorSourceWorkspace | undefined
  source: 'node' | 'task'
}) {
  const t = useTranslate()
  const { Icon, tone } = SEVERITY_STYLE[finding.severity]
  return (
    <li>
      <Collapsible>
        <CollapsibleTrigger asChild>
          <button
            type="button"
            className="group flex min-h-9 w-full cursor-pointer items-start gap-2 px-3 py-2 text-left hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring pointer-coarse:min-h-11"
          >
            <Icon aria-hidden="true" className={cn('mt-0.5 size-4 shrink-0', tone)} />
            <span className="min-w-0 flex-1">
              <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
                <span className="text-sm font-medium break-words">{findingTitle(t, finding)}</span>
                <Badge
                  variant="outline"
                  title={
                    source === 'task'
                      ? t('automations.pipeline.findings.reportedBy', 'Reported by the task')
                      : t('automations.pipeline.findings.stage', 'Stage')
                  }
                >
                  {source === 'task'
                    ? t('automations.pipeline.findings.taskReport', 'Task report')
                    : finding.source.nodeName}
                </Badge>
                {finding.source.agent && (
                  <Badge
                    variant="ghost"
                    title={t('automations.pipeline.findings.worker', 'Worker')}
                  >
                    {finding.source.agent}
                  </Badge>
                )}
              </span>
              <span className="mt-0.5 flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs text-muted-foreground">
                <LocationText finding={finding} workspace={workspace} />
                {finding.at !== undefined && (
                  <time className="tabular-nums">{formatAutomationDateTime(finding.at, t)}</time>
                )}
              </span>
            </span>
            <ChevronRight
              aria-hidden="true"
              className="mt-0.5 size-3.5 shrink-0 text-muted-foreground transition-transform group-data-[state=open]:rotate-90 motion-reduce:transition-none"
            />
          </button>
        </CollapsibleTrigger>
        <CollapsibleContent>
          <div className="px-3 pb-3 pl-9">
            <FindingDetail finding={finding} />
          </div>
        </CollapsibleContent>
      </Collapsible>
    </li>
  )
}

export function PipelineFindingsPanel({
  findings,
  workspace,
  className,
  emptyLabel
}: {
  findings: readonly PipelineFinding[]
  workspace?: EditorSourceWorkspace
  className?: string
  /** Shown when the run recorded no findings; keep the claim scoped to the evidence read. */
  emptyLabel?: string
}) {
  const t = useTranslate()
  const [filter, setFilter] = useState<SeverityFilter>('all')
  const counts = pipelineFindingCounts(findings)
  const visible = filterPipelineFindings(findings, filter)
  const title = t('automations.pipeline.findings.title', 'Findings')
  return (
    <section
      aria-label={title}
      className={cn(
        'min-w-0 overflow-hidden rounded-lg border border-border bg-card/50',
        className
      )}
    >
      <header className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 px-3 py-2.5">
        <h4 className="flex items-center gap-2 text-sm font-semibold">
          <ShieldAlert aria-hidden="true" className="size-4 text-muted-foreground" />
          {title}
          <span className="font-mono text-xs font-normal tabular-nums text-muted-foreground">
            {counts.all}
          </span>
        </h4>
        {counts.all > 0 && (
          <SeverityFilterPills value={filter} counts={counts} onChange={setFilter} />
        )}
      </header>
      {visible.length === 0 ? (
        <p className="border-t border-border/50 px-3 py-6 text-center text-xs text-muted-foreground">
          {counts.all === 0
            ? (emptyLabel ??
              t(
                'automations.pipeline.findings.empty',
                'This run recorded no defects, failed checks or reviews.'
              ))
            : t('automations.pipeline.findings.filteredEmpty', 'No findings at this severity.')}
        </p>
      ) : (
        <ul className="divide-y divide-border/50 border-t border-border/50">
          {visible.map((finding) => (
            <FindingRow
              key={finding.id}
              finding={finding}
              workspace={workspace}
              source={finding.source.nodeId ? 'node' : 'task'}
            />
          ))}
        </ul>
      )}
    </section>
  )
}
