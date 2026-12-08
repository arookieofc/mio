import { useEffect, useState } from 'react'
import { useTranslate } from '@/i18n/use-translate'
import { callRuntimeRpc } from '@/runtime/rpc/calls/runtime-rpc-call'
import { MIO_WORKTREE_FILE_CHANGE_EVENT } from '@/runtime/files/watching/worktree-file-change-event'
import { Button } from '@/components/ui/button'
import type { PipelineExecution } from '../../../../../shared/automations/automation-pipeline'
import type { GitStatusResult } from '../../../../../shared/git/status/git-status-types'
import type { AutomationPrecheckResult } from '../../../../../shared/automations/history/automation-run'
import type { RuntimeClientTarget } from '../../../../../shared/remote-runtime/host-catalog/runtime-client-target'

function CheckOutput({ label, result }: { label: string; result?: AutomationPrecheckResult }) {
  const t = useTranslate()
  if (!result) {
    return null
  }
  return (
    <details className="text-xs">
      <summary className="cursor-pointer font-medium">
        {label} · <code>{result.command}</code>
      </summary>
      <pre className="scrollbar-sleek mt-1 max-h-48 overflow-auto whitespace-pre-wrap break-words rounded bg-muted p-2">
        {result.exitCode !== null &&
          `${t('automations.pipeline.test.exit', 'Exit code {{code}}', { code: result.exitCode })}\n`}
        {[result.error, result.stdout, result.stderr].filter(Boolean).join('\n')}
      </pre>
    </details>
  )
}

export function BugfixRunEvidence({
  state,
  objective,
  target,
  decision
}: {
  state: PipelineExecution
  objective?: string
  target: RuntimeClientTarget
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
  if (!gate || !('regression' in gate)) {
    return null
  }
  const baseline = receipts[0]?.regression?.baselineSha
  const outstanding =
    state.visits.findLast((visit) => visit.hold && !visit.next && !visit.rejected)?.hold ??
    state.stopped ??
    decision
  return (
    <section className="flex min-w-0 flex-col gap-2 rounded-md border border-border p-3">
      <h3 className="text-sm font-semibold">
        {t('automations.regression.heading', 'Defect verification')}
      </h3>
      <p className="whitespace-pre-wrap break-words text-sm">{objective}</p>
      <p className="text-xs">
        {t('automations.regression.criterion', 'Acceptance criterion')} ·{' '}
        {gate.regression.criterion}
      </p>
      {baseline && (
        <p className="break-all text-xs">
          {t('automations.regression.baseline', 'Original commit')} · <code>{baseline}</code>
        </p>
      )}
      {red?.headSha && (
        <p className="break-all text-xs">
          {t('automations.regression.red', 'Defect reproduced at')} · <code>{red.headSha}</code>
        </p>
      )}
      <CheckOutput
        label={t('automations.regression.reproduction', 'Reproduction output')}
        result={red?.regression?.probe}
      />
      {candidate && (
        <p className="break-all text-xs">
          {green?.headSha
            ? t('automations.regression.green', 'Fix verified at')
            : t('automations.regression.attempt', 'Candidate checked')}{' '}
          · <code>{candidate}</code>
        </p>
      )}
      <CheckOutput
        label={t('automations.regression.probe', 'Regression output')}
        result={green?.regression?.probe}
      />
      <CheckOutput
        label={t('automations.regression.replay', 'Revised check on original implementation')}
        result={green?.regression?.baselineProbe}
      />
      {green?.regression?.changeSummary && (
        <details className="text-xs">
          <summary className="cursor-pointer">
            {t('automations.regression.changes', 'Candidate changes')}
          </summary>
          <pre className="whitespace-pre-wrap break-words">{green.regression.changeSummary}</pre>
        </details>
      )}
      <CheckOutput
        label={t('automations.regression.project', 'Project verification')}
        result={green?.regression?.verification}
      />
      {candidate && (
        <div className="flex flex-wrap items-center gap-2 text-xs">
          {current?.key !== checkoutKey || !current.head
            ? t('automations.regression.unknown', 'Current checkout unconfirmed')
            : current.head !== candidate || current.dirty
              ? t('automations.regression.stale', 'Current checkout needs new evidence')
              : t('automations.regression.same', 'Checkout matches the recorded candidate')}
          <Button size="xs" variant="ghost" onClick={() => refresh((previous) => previous + 1)}>
            {t('automations.regression.refresh', 'Recheck checkout')}
          </Button>
        </div>
      )}
      <p className="break-words text-xs">
        {outstanding
          ? `${t('automations.regression.decision', 'Needs a decision')} · ${outstanding}`
          : t('automations.regression.noDecision', 'No pending decision recorded')}
      </p>
    </section>
  )
}
