import { useCallback, useEffect, useRef, useState } from 'react'
import { toast } from 'sonner'
import type {
  MioUninstallFinishAction,
  MioUninstallPlan,
  MioUninstallRunStepArgs,
  MioUninstallStep
} from '../../../../../../shared/uninstall/mio-uninstall-types'
import { useMountedRef } from '@/hooks/useMountedRef'
import { translate } from '@/i18n/i18n'
import {
  markMioUninstallStepFailed,
  mergeMioUninstallStepResult,
  runMioUninstallSteps,
  shouldRemoveHookScriptsAfterAgentRetry
} from './mio-uninstall-plan-state'

export type MioUninstallPhase = 'idle' | 'running' | 'done'

export type MioUninstallModel = {
  plan: MioUninstallPlan | null
  loadFailed: boolean
  phase: MioUninstallPhase
  runningStep: MioUninstallStep | null
  /** `step` or `step:id` keys with a retry in flight. */
  retrying: ReadonlySet<string>
  start: () => void
  retry: (args: MioUninstallRunStepArgs) => void
  reload: () => void
  finish: (action: MioUninstallFinishAction) => void
}

export function mioUninstallRetryKey(step: MioUninstallStep, id?: string): string {
  return id ? `${step}:${id}` : step
}

const failureDetail = (): string =>
  translate('settings.uninstall.stepFailed', 'Mio could not finish this step.')

/** Loads the plan on mount (the collapsed summary names every part) and drives the step runner. */
export function useMioUninstall(): MioUninstallModel {
  const mountedRef = useMountedRef()
  const [plan, setPlan] = useState<MioUninstallPlan | null>(null)
  const [loadFailed, setLoadFailed] = useState(false)
  const [phase, setPhase] = useState<MioUninstallPhase>('idle')
  const [runningStep, setRunningStep] = useState<MioUninstallStep | null>(null)
  const [retrying, setRetrying] = useState<ReadonlySet<string>>(() => new Set())
  const planRef = useRef<MioUninstallPlan | null>(null)

  const applyPlan = useCallback((next: MioUninstallPlan): void => {
    planRef.current = next
    setPlan(next)
  }, [])

  const reload = useCallback((): void => {
    setLoadFailed(false)
    window.api.mioUninstall.getPlan().then(
      (next) => {
        if (mountedRef.current) {
          applyPlan(next)
        }
      },
      (error) => {
        console.error('[uninstall] failed to read the uninstall plan:', error)
        if (mountedRef.current) {
          setLoadFailed(true)
        }
      }
    )
  }, [applyPlan, mountedRef])

  useEffect(() => {
    reload()
  }, [reload])

  const start = useCallback((): void => {
    const initial = planRef.current
    if (!initial || phase !== 'idle') {
      return
    }
    setPhase('running')
    void runMioUninstallSteps(
      initial,
      (args) => window.api.mioUninstall.runStep(args),
      failureDetail(),
      (next, step) => {
        if (mountedRef.current) {
          applyPlan(next)
          setRunningStep(step)
        }
      }
    ).then(() => {
      if (mountedRef.current) {
        setPhase('done')
      }
    })
  }, [applyPlan, mountedRef, phase])

  const retry = useCallback(
    (args: MioUninstallRunStepArgs): void => {
      const run = (stepArgs: MioUninstallRunStepArgs): void => {
        const keys = stepArgs.only?.map((id) => mioUninstallRetryKey(stepArgs.step, id)) ?? [
          mioUninstallRetryKey(stepArgs.step)
        ]
        setRetrying((prev) => new Set([...prev, ...keys]))
        const fold = (update: (current: MioUninstallPlan) => MioUninstallPlan): void => {
          if (mountedRef.current && planRef.current) {
            // Into the latest plan, since retries can finish out of order.
            applyPlan(update(planRef.current))
          }
        }
        window.api.mioUninstall
          .runStep(stepArgs)
          .then(
            (next) => {
              fold((current) => mergeMioUninstallStepResult(current, next, stepArgs))
              // The run kept the scripts for the agent that failed; now nothing uses them.
              if (
                stepArgs.step === 'agent-hooks' &&
                mountedRef.current &&
                planRef.current &&
                shouldRemoveHookScriptsAfterAgentRetry(planRef.current)
              ) {
                run({ step: 'hook-scripts' })
              }
            },
            (error) => {
              console.error(`[uninstall] retry of ${stepArgs.step} failed:`, error)
              fold((current) => markMioUninstallStepFailed(current, stepArgs, failureDetail()))
            }
          )
          .finally(() => {
            if (mountedRef.current) {
              setRetrying((prev) => new Set([...prev].filter((key) => !keys.includes(key))))
            }
          })
      }
      run(args)
    },
    [applyPlan, mountedRef]
  )

  const finish = useCallback((action: MioUninstallFinishAction): void => {
    window.api.mioUninstall.finish(action).catch((error) => {
      console.error(`[uninstall] finish(${action}) failed:`, error)
      toast.error(translate('settings.uninstall.finishFailed', 'Mio could not do that.'))
    })
  }, [])

  return { plan, loadFailed, phase, runningStep, retrying, start, retry, reload, finish }
}
