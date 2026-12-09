import {
  linearConnectForTarget,
  linearDisconnectWorkspaceForTarget,
  linearStatusForTarget,
  linearTestConnectionForTarget
} from '@/runtime/linear/runtime-linear-client'
import { useAppStore } from '@/store'
import { errorMessage } from '../../../../../shared/errors/error-message'
import { useHostTaskTrackerConnection } from './use-host-task-tracker-connection'

export function useHostLinearConnection(environmentId: string | null, available: boolean) {
  const { target, hostLabel, change, ...connection } = useHostTaskTrackerConnection({
    environmentId,
    available,
    integration: 'linear',
    readStatus: linearStatusForTarget,
    refreshDefault: (expectedRuntimeContextKey) => {
      void useAppStore.getState().checkLinearConnection(true, expectedRuntimeContextKey)
    }
  })
  const asConnectionError = (error: unknown) => ({ ok: false as const, error: errorMessage(error) })
  return {
    ...connection,
    host: {
      label: hostLabel,
      remote: environmentId !== null,
      connect: (apiKey: string) =>
        change((options) => linearConnectForTarget(target, apiKey, options)).catch(
          asConnectionError
        )
    },
    test: (workspaceId: string) =>
      change((options) => linearTestConnectionForTarget(target, workspaceId, options)).catch(
        asConnectionError
      ),
    disconnect: (workspaceId: string) =>
      change((options) => linearDisconnectWorkspaceForTarget(target, workspaceId, options))
  }
}
