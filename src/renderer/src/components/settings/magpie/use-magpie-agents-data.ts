import { useCallback, useEffect, useState } from 'react'
import { toast } from 'sonner'
import { callRuntimeRpc } from '@/runtime/rpc/calls/runtime-rpc-call'
import type {
  MagpieAgentSummary,
  MagpieAgentsResponse
} from '../../../../../shared/magpie/magpie-types'
import type { RuntimeClientTarget } from '../../../../../shared/remote-runtime/host-catalog/runtime-client-target'

function toErrorMessage(cause: unknown): string {
  return cause instanceof Error ? cause.message : String(cause)
}

function buildTarget(environmentId: string | null): RuntimeClientTarget {
  return environmentId ? { kind: 'environment', environmentId } : { kind: 'local' }
}

async function runAgentAction(
  target: RuntimeClientTarget,
  action:
    | { kind: 'setModel'; agent: string; model: string; effort?: string }
    | { kind: 'disconnect'; agent: string },
  onSuccess: (agents: MagpieAgentSummary[]) => void,
  onBusyChange: (agent: string | null) => void
): Promise<void> {
  onBusyChange(action.agent)
  try {
    const response =
      action.kind === 'setModel'
        ? await callRuntimeRpc<MagpieAgentsResponse>(target, 'magpie.setAgentModel', {
            agent: action.agent,
            model: action.model,
            ...(action.effort !== undefined ? { effort: action.effort } : {})
          })
        : await callRuntimeRpc<MagpieAgentsResponse>(target, 'magpie.disconnectAgent', {
            agent: action.agent
          })
    onSuccess(response.agents)
  } catch (cause) {
    toast.error(toErrorMessage(cause))
  } finally {
    onBusyChange(null)
  }
}

export function useMagpieAgentsData(target: RuntimeClientTarget, refreshNonce: number) {
  const [agents, setAgents] = useState<MagpieAgentSummary[] | null>(null)
  const [agentsLoading, setAgentsLoading] = useState(false)
  const [agentsError, setAgentsError] = useState<string | null>(null)
  const [agentActionBusy, setAgentActionBusy] = useState<string | null>(null)

  const environmentId = target.kind === 'environment' ? target.environmentId : null

  useEffect(() => {
    const controller = new AbortController()
    setAgentsLoading(true)
    setAgentsError(null)
    void callRuntimeRpc<MagpieAgentsResponse>(
      buildTarget(environmentId),
      'magpie.agents',
      {},
      { signal: controller.signal }
    )
      .then((res) => {
        if (!controller.signal.aborted) {
          setAgents(res.agents)
        }
      })
      .catch((cause: unknown) => {
        if (!controller.signal.aborted) {
          setAgentsError(toErrorMessage(cause))
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setAgentsLoading(false)
        }
      })
    return () => controller.abort()
  }, [environmentId, refreshNonce])

  const setAgentModel = useCallback(
    (agent: string, model: string, effort?: string) => {
      return runAgentAction(
        buildTarget(environmentId),
        { kind: 'setModel', agent, model, ...(effort !== undefined ? { effort } : {}) },
        setAgents,
        setAgentActionBusy
      )
    },
    [environmentId]
  )

  const disconnectAgent = useCallback(
    (agent: string) => {
      return runAgentAction(
        buildTarget(environmentId),
        { kind: 'disconnect', agent },
        setAgents,
        setAgentActionBusy
      )
    },
    [environmentId]
  )

  return {
    agents,
    setAgents,
    agentsLoading,
    agentsError,
    agentActionBusy,
    setAgentModel,
    disconnectAgent
  }
}
