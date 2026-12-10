import { useEffect, useState } from 'react'
import { callRuntimeRpc } from '@/runtime/rpc/calls/runtime-rpc-call'
import { RuntimeRpcCallError } from '@/runtime/rpc/calls/runtime-rpc-result'
import type { PipelineActivityPage } from '../../../../../shared/automations/pipeline-activity'
import type { RuntimeClientTarget } from '../../../../../shared/remote-runtime/host-catalog/runtime-client-target'

type ReadState = { page?: PipelineActivityPage; error?: true }

function refreshPage(current: PipelineActivityPage | undefined, latest: PipelineActivityPage) {
  const first = current?.events[0]?.sequence
  if (!current || !first || !latest.events.some((event) => event.sequence === first)) {
    return latest
  }
  return {
    events: [...latest.events.filter((event) => event.sequence > first), ...current.events],
    before: current.before
  }
}

export function usePipelineActivity({
  target,
  runId,
  pairingRevision,
  revision
}: {
  target: RuntimeClientTarget
  runId: string
  pairingRevision?: number
  revision: object
}) {
  const [state, setState] = useState<ReadState>({})
  const [before, setBefore] = useState<number>()
  useEffect(() => {
    const controller = new AbortController()
    void callRuntimeRpc<PipelineActivityPage>(
      target,
      'orchestration.pipelineActivity',
      { run: runId },
      {
        signal: controller.signal,
        background: true,
        expectedEnvironmentPairingRevision: pairingRevision
      }
    ).then(
      (latest) => {
        if (!controller.signal.aborted) {
          setState((current) => ({ page: refreshPage(current.page, latest) }))
        }
      },
      (error: unknown) => {
        if (!controller.signal.aborted) {
          if (error instanceof RuntimeRpcCallError && error.code === 'method_not_found') {
            setState({})
          } else {
            setState((current) => ({ ...current, error: true }))
          }
        }
      }
    )
    return () => controller.abort()
  }, [target, runId, pairingRevision, revision])

  useEffect(() => {
    if (before === undefined) {
      return
    }
    const controller = new AbortController()
    void callRuntimeRpc<PipelineActivityPage>(
      target,
      'orchestration.pipelineActivity',
      { run: runId, before },
      { signal: controller.signal, expectedEnvironmentPairingRevision: pairingRevision }
    ).then(
      (older) => {
        if (!controller.signal.aborted) {
          setState((current) =>
            current.page?.before === before
              ? {
                  page: { events: [...current.page.events, ...older.events], before: older.before }
                }
              : current
          )
          setBefore(undefined)
        }
      },
      () => {
        if (!controller.signal.aborted) {
          setState((current) => ({ ...current, error: true }))
          setBefore(undefined)
        }
      }
    )
    return () => controller.abort()
  }, [target, runId, pairingRevision, before])

  return {
    ...state,
    loadingOlder: before !== undefined,
    loadOlder: () => {
      if (state.page?.before != null) {
        setBefore(state.page.before)
      }
    }
  }
}
