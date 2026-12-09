import { useEffect, useMemo, useState } from 'react'
import {
  CheckCheck,
  CircleHelp,
  FlaskConical,
  GitCommitHorizontal,
  MessageSquare,
  RefreshCw,
  TriangleAlert
} from 'lucide-react'
import { CopyTextButton } from '@/components/clipboard/CopyTextButton'
import { Badge } from '@/components/ui/badge'
import { cn } from '@/lib/class-names'
import { BugfixEvidenceChecks } from './BugfixEvidenceChecks'
import { useTranslate } from '@/i18n/use-translate'
import { callRuntimeRpc } from '@/runtime/rpc/calls/runtime-rpc-call'
import { MIO_WORKTREE_FILE_CHANGE_EVENT } from '@/runtime/files/watching/worktree-file-change-event'
import { Button } from '@/components/ui/button'
import type { PipelineExecution } from '../../../../../shared/automations/automation-pipeline'
import type { GitStatusResult } from '../../../../../shared/git/status/git-status-types'
import type { RuntimeClientTarget } from '../../../../../shared/remote-runtime/host-catalog/runtime-client-target'
import { buildPipelineFindings } from './pipeline-findings-model'
import { PipelineFindingsPanel, pipelineFindingsWorkspace } from './PipelineFindingsPanel'

export function BugfixRunEvidence({
  state,
  objective,
  target,
  active,
  decision
}: {
  state: PipelineExecution
  objective?: string
  target: RuntimeClientTarget
  active: boolean
  decision?: string
}) {
  const t = useTranslate()
  const gate = state.graph.nodes.find(
    (node) => node.testGate && 'regression' in node.testGate
  )?.testGate
  const workspace = state.graph.runtimeTarget?.workspaceId
  const cwd = state.graph.runtimeTarget?.cwd
  const receipts = state.visits.flatMap((visit) => (visit.test?.regression ? [visit.test] : []))
  const red = receipts.findLast((test) => test.regression?.phase === 'reproduce')
  const green = receipts.findLast((test) => test.regression?.phase === 'verify-fix')
  const candidate = green?.regression?.checkedSha
  const checkoutKey = JSON.stringify([target, workspace, candidate])
  const [revision, refresh] = useState(0)
  const [current, setCurrent] = useState<{ key: string; head?: string; dirty: boolean }>()
  useEffect(() => {
    if (!candidate || !workspace) {
      return
    }
    const controller = new AbortController()
    const onFocus = () => refresh((previous) => previous + 1)
    let timer: ReturnType<typeof setTimeout> | undefined
    const changed = (event: WindowEventMap[typeof MIO_WORKTREE_FILE_CHANGE_EVENT]) => {
      if (event.detail.payload.worktreePath !== cwd) {
        return
      }
      clearTimeout(timer)
      timer = setTimeout(onFocus, 200)
    }
    window.addEventListener('focus', onFocus)
    window.addEventListener(MIO_WORKTREE_FILE_CHANGE_EVENT, changed)
    void callRuntimeRpc<GitStatusResult>(
      target,
      'git.status',
      { worktree: `id:${workspace}` },
      { signal: controller.signal, background: true }
    ).then(
      (result) => {
        if (!controller.signal.aborted) {
          setCurrent({
            key: checkoutKey,
            head: result.readError ? undefined : result.head,
            dirty: result.entries.length > 0
          })
        }
      },
      () => {
        if (!controller.signal.aborted) {
          setCurrent(undefined)
        }
      }
    )
    return () => {
      controller.abort()
      window.removeEventListener('focus', onFocus)
      window.removeEventListener(MIO_WORKTREE_FILE_CHANGE_EVENT, changed)
      clearTimeout(timer)
    }
  }, [target, workspace, cwd, candidate, checkoutKey, revision])
  const findings = useMemo(() => {
    if (!gate || !('regression' in gate)) {
      return []
    }
    return buildPipelineFindings({
      graph: state.graph,
      visits: state.visits,
      // The regression receipt already owns the recorded outputs; the panel must not repeat them as
      // worker reports it cannot attribute to a task row.
      tasks: [],
      workers: []
    })
  }, [gate, state.graph, state.visits])
  if (!gate || !('regression' in gate)) {
    return null
  }
  const baseline = receipts[0]?.regression?.baselineSha
  const spec =
    gate.regression === 'from-run'
      ? state.visits.findLast((visit) => visit.acceptance)?.acceptance
      : gate.regression
  const riskLevel = green?.headSha ? green.regression?.risk?.level : undefined
  const needsRiskReview = riskLevel === 'L2' || riskLevel === 'unclassified'
  const outstanding =
    state.visits.findLast((visit) => visit.hold && !visit.next && !visit.rejected)?.hold ??
    state.stopped ??
    decision
  const known = current?.key === checkoutKey && Boolean(current.head)
  const stale = known && (current?.head !== candidate || current?.dirty)
  const matches = known && !stale
  const labelClass = 'text-2xs font-semibold uppercase tracking-wider text-muted-foreground'
  return (
    <section className="@container grid min-w-0 gap-3">
      <div className="min-w-0 overflow-hidden rounded-xl border bg-card text-card-foreground">
        <header className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 border-b px-4 py-3 @xl:px-5">
          <div className="flex items-center gap-2.5">
            <span className="flex size-8 items-center justify-center rounded-md border bg-muted/40">
              <FlaskConical aria-hidden="true" className="size-4" />
            </span>
            <h3 className="text-base font-semibold">
              {t('automations.regression.heading', 'Defect verification')}
            </h3>
          </div>
          {candidate && (
            <div className="flex flex-wrap items-center gap-1.5">
              <Badge variant={stale ? 'warning' : 'outline'}>
                {stale ? (
                  <TriangleAlert aria-hidden="true" />
                ) : matches && green?.headSha ? (
                  <CheckCheck aria-hidden="true" className="text-status-success" />
                ) : (
                  <GitCommitHorizontal aria-hidden="true" />
                )}
                {!known
                  ? t('automations.regression.unknown', 'Current checkout unconfirmed')
                  : stale
                    ? t('automations.regression.stale', 'Current checkout needs new evidence')
                    : green?.headSha
                      ? t('automations.regression.checkoutVerified', 'Checkout verified')
                      : t('automations.regression.same', 'Checkout matches the recorded candidate')}
              </Badge>
              <Button
                type="button"
                size="icon-xs"
                variant="ghost"
                title={t('automations.regression.refresh', 'Recheck checkout')}
                aria-label={t('automations.regression.refresh', 'Recheck checkout')}
                onClick={() => refresh((previous) => previous + 1)}
              >
                <RefreshCw aria-hidden="true" />
              </Button>
            </div>
          )}
        </header>
        <div
          className={cn(
            'grid min-w-0',
            spec &&
              'divide-y divide-border @3xl:grid-cols-[minmax(0,4fr)_minmax(0,5fr)] @3xl:divide-x @3xl:divide-y-0'
          )}
        >
          <div className="flex min-w-0 flex-col gap-4 bg-muted/25 px-4 py-5 @xl:px-5">
            {objective && (
              <div>
                <h4 className={labelClass}>
                  {t('automations.regression.intent', 'Reported defect')}
                </h4>
                <p className="mt-1.5 whitespace-pre-wrap break-words text-base font-medium leading-relaxed">
                  {objective}
                </p>
              </div>
            )}
            <div>
              <h4 className={labelClass}>
                {t('automations.regression.criterion', 'Acceptance criterion')}
              </h4>
              <p className="mt-1.5 whitespace-pre-wrap break-words text-sm leading-relaxed">
                {spec?.criterion ??
                  t('automations.regression.noCriterion', 'Acceptance criterion not yet recorded')}
              </p>
            </div>
            {baseline && (
              <div className="mt-auto flex min-w-0 flex-wrap items-center gap-2 pt-1 text-xs text-muted-foreground">
                <GitCommitHorizontal aria-hidden="true" className="size-4" />
                <span>{t('automations.regression.baseline', 'Original commit')}</span>
                <code className="font-mono text-foreground">{baseline.slice(0, 8)}</code>
                <CopyTextButton
                  text={baseline}
                  label={t('automations.regression.copyBase', 'Copy original commit SHA')}
                />
              </div>
            )}
          </div>
          {spec && (
            <BugfixEvidenceChecks
              spec={spec}
              red={red}
              green={green}
              showPending={active && !state.stopped}
            />
          )}
        </div>
        {(outstanding || !needsRiskReview) && (
          <footer
            className={cn(
              'flex items-start gap-2 border-t px-4 py-2.5 text-xs @xl:px-5',
              outstanding
                ? 'bg-status-warning-background text-status-warning-text'
                : 'text-muted-foreground'
            )}
          >
            {outstanding ? (
              <CircleHelp aria-hidden="true" className="size-4 shrink-0" />
            ) : (
              <MessageSquare aria-hidden="true" className="size-4 shrink-0" />
            )}
            {outstanding ? (
              <p className="break-words">
                <strong>
                  {state.stopped && outstanding === state.stopped
                    ? t('automations.regression.stopped', 'Run stopped')
                    : t('automations.regression.decision', 'Needs a decision')}
                </strong>
                {' · '}
                {outstanding}
              </p>
            ) : (
              <span>{t('automations.regression.noDecision', 'No pending decision recorded')}</span>
            )}
          </footer>
        )}
      </div>
      <PipelineFindingsPanel
        findings={findings}
        workspace={pipelineFindingsWorkspace(state.graph.runtimeTarget, target)}
      />
    </section>
  )
}
