import {
  jiraConnectForTarget,
  jiraDisconnectForTarget,
  jiraTestConnectionForTarget
} from '@/runtime/jira/runtime-jira-client'
import { jiraStatusForTarget } from '@/runtime/jira/runtime-jira-project-client'
import { useAppStore } from '@/store'
import { errorMessage } from '../../../../../shared/errors/error-message'
import type { JiraConnectArgs } from '../../../../../shared/jira/jira-types'
import { useHostTaskTrackerConnection } from './use-host-task-tracker-connection'

export function useHostJiraConnection(environmentId: string | null, available: boolean) {
  const { target, hostLabel, change, ...connection } = useHostTaskTrackerConnection({
    environmentId,
    available,
    integration: 'jira',
    readStatus: jiraStatusForTarget,
    refreshDefault: (expectedRuntimeContextKey) => {
      void useAppStore.getState().checkJiraConnection(expectedRuntimeContextKey)
    }
  })
  const asConnectionError = (error: unknown) => ({ ok: false as const, error: errorMessage(error) })
  return {
    ...connection,
    host: {
      label: hostLabel,
      remote: environmentId !== null,
      supportsScopedTokens:
        environmentId === null || connection.status?.supportsScopedTokens === true,
      connect: (args: JiraConnectArgs) =>
        change((options) => jiraConnectForTarget(target, args, options)).catch(asConnectionError)
    },
    test: (siteId: string) =>
      change((options) => jiraTestConnectionForTarget(target, siteId, options)).catch(
        asConnectionError
      ),
    disconnect: (siteId?: string) =>
      change((options) => jiraDisconnectForTarget(target, siteId, options))
  }
}
