import { useEffect, useState } from 'react'
import { useIntlLocale, useTranslate } from '@/i18n/use-translate'
import { callRuntimeRpc } from '@/runtime/rpc/calls/runtime-rpc-call'
import type { PipelineExecution } from '../../../../../shared/automations/automation-pipeline'
import type { AutomationRun } from '../../../../../shared/automations/history/automation-run'
import type { RuntimeClientTarget } from '../../../../../shared/remote-runtime/host-catalog/runtime-client-target'
import type { PipelineRunTasks, RunTask } from './PipelineRunTrace'
import { previousCompletedRun } from './pipeline-baseline-comparison-model'
import { formatAutomationRunLabel } from './automation-run-identity-label'
import { PipelinePlanVsActualCard } from './PipelinePlanVsActualCard'

type BaselineFrame = {
  pipeline: PipelineExecution
  tasks: readonly RunTask[]
}

type BaselineRead = { key: string; frame: BaselineFrame } | { key: string; unavailable: true }

/**
 * Reads the earlier completed run's own task list so the comparison contains only recorded
 * stage timings. The README's plan is never used as a timing baseline.
 */
export function PipelineRunBaselineComparison({
  run,
  runs,
  current,
  currentTasks,
  target,
  pairingRevision
}: {
  run: AutomationRun
  runs: readonly AutomationRun[]
  current: PipelineExecution
  currentTasks: readonly RunTask[]
  target: RuntimeClientTarget
  pairingRevision?: number
}) {
  const t = useTranslate()
  const locale = useIntlLocale()
  const prior = previousCompletedRun(runs, run)
  const priorRunId = prior?.orchestrationRunId
  const key = JSON.stringify([run.id, prior?.id, priorRunId])
  const [read, setRead] = useState<BaselineRead>()
  useEffect(() => {
    if (!priorRunId) {
      return
    }
    const controller = new AbortController()
    void callRuntimeRpc<PipelineRunTasks>(
      target,
      'orchestration.taskList',
      { run: priorRunId, brief: true, graph: true },
      {
        signal: controller.signal,
        background: true,
        expectedEnvironmentPairingRevision: pairingRevision
      }
    ).then(
      (result) => {
        if (controller.signal.aborted) {
          return
        }
        setRead(
          result.pipeline
            ? {
                key,
                frame: { pipeline: result.pipeline, tasks: result.tasks }
              }
            : { key, unavailable: true }
        )
      },
      () => {
        if (!controller.signal.aborted) {
          setRead({ key, unavailable: true })
        }
      }
    )
    return () => controller.abort()
  }, [key, priorRunId, target, pairingRevision])
  const currentRead = read?.key === key ? read : undefined
  const baseline = currentRead && 'frame' in currentRead ? currentRead.frame : undefined
  return (
    <PipelinePlanVsActualCard
      current={current}
      currentTasks={currentTasks}
      baseline={baseline}
      baselineLabel={prior ? formatAutomationRunLabel(prior, t, locale) : undefined}
      state={
        !prior
          ? 'none'
          : currentRead && 'unavailable' in currentRead
            ? 'unavailable'
            : baseline
              ? 'ready'
              : 'loading'
      }
    />
  )
}
