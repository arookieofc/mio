import { UnsealedCredentialNotice } from '../../provider-accounts/UnsealedCredentialNotice'
import { useState } from 'react'
import { JiraConnectDialog, type JiraConnectDialogHost } from './jira-connect-dialog'
import { toast } from 'sonner'
import { JiraIcon } from '@/components/icons/JiraIcon'
import { Button } from '@/components/ui/button'
import {
  getProviderRuntimeContextKey,
  useEnvironmentRuntimeContextKey,
  useProviderRuntimeSessionValue
} from '@/runtime/hosts/observations/provider-runtime-context'
import { defaultScopeHost } from '@/runtime/hosts/selection/default-creation-host'
import { useAppStore } from '@/store/index'
import {
  IntegrationCardDetails,
  IntegrationCardShell
} from '../presentation/integration-card-shell'
import { useProviderAccountScope } from '../../provider-accounts/use-provider-host-scope'
import { JIRA_INTEGRATION_SECTION_ID } from './task-provider-integration-section-ids'
import { useTranslate } from '@/i18n/use-translate'
import { useMountedRef } from '@/hooks/useMountedRef'
import type { SettingsHostScope } from '../../settings/host-scope/settings-host-scope'
import type { ProviderHostScope } from '../../provider-accounts/provider-account-scope'
import { getRuntimeEnvironmentRevision } from '@/runtime/rpc/environment-revisions/runtime-environment-revision'
import { runtimeTargetEnvironmentId } from '@/runtime/rpc/targets/runtime-client-target'
import { errorMessage } from '../../../../../shared/errors/error-message'
import { useHostJiraConnection } from './use-host-jira-connection'
import {
  TaskTrackerAccountScopeRow,
  TaskTrackerConnectionList,
  useTaskTrackerConnectionTests
} from './task-tracker-connections'

type JiraCardConnection = Omit<ReturnType<typeof useHostJiraConnection>, 'host'> & {
  host?: JiraConnectDialogHost
  remote: boolean
}

export function JiraIntegrationCard({
  hostScope
}: {
  hostScope?: SettingsHostScope
}): React.JSX.Element {
  return hostScope ? <PickedHostJiraCard scope={hostScope} /> : <DefaultHostJiraCard />
}

function PickedHostJiraCard({ scope }: { scope: SettingsHostScope }): React.JSX.Element {
  const environmentId = runtimeTargetEnvironmentId(scope.target)
  const hostContextKey = useEnvironmentRuntimeContextKey(environmentId)
  const revision = environmentId ? getRuntimeEnvironmentRevision(environmentId) : undefined
  return (
    <PickedHostJiraCardVisit
      key={`${hostContextKey}:${revision}:${scope.available}`}
      scope={scope}
      environmentId={environmentId}
    />
  )
}

function PickedHostJiraCardVisit({
  scope,
  environmentId
}: {
  scope: SettingsHostScope
  environmentId: string | null
}) {
  const t = useTranslate()
  const connection = useHostJiraConnection(environmentId, scope.available)
  const accountScope = useProviderAccountScope(scope.target)
  return (
    <JiraIntegrationCardView
      connection={{ ...connection, remote: connection.host.remote }}
      scope={{
        label: accountScope.label,
        description: t(
          'components.integrations.jira.settingsHostScope',
          'This host stores its own Jira credentials.'
        )
      }}
    />
  )
}

function DefaultHostJiraCard(): React.JSX.Element {
  const jiraStatus = useAppStore((s) => s.jiraStatus)
  const jiraStatusChecked = useAppStore((s) => s.jiraStatusChecked)
  const jiraStatusContextKey = useAppStore((s) => s.jiraStatusContextKey)
  const checkJiraConnection = useAppStore((s) => s.checkJiraConnection)
  const disconnectJira = useAppStore((s) => s.disconnectJira)
  const testJiraConnection = useAppStore((s) => s.testJiraConnection)
  const settings = useAppStore((s) => s.settings)

  const providerRuntimeContextKey = useProviderRuntimeSessionValue(() =>
    getProviderRuntimeContextKey(settings)
  )
  const contextMatches = jiraStatusContextKey === providerRuntimeContextKey
  const target = defaultScopeHost(settings)
  const scope = useProviderAccountScope(target)
  return (
    <JiraIntegrationCardView
      key={providerRuntimeContextKey}
      scope={scope}
      connection={{
        status: contextMatches ? jiraStatus : null,
        checking: !contextMatches || !jiraStatusChecked,
        busy: false,
        unreachableNote: null,
        writeBlockedNote: null,
        recheck: () => void checkJiraConnection(),
        test: testJiraConnection,
        disconnect: disconnectJira,
        remote: target.kind === 'environment'
      }}
    />
  )
}

function JiraIntegrationCardView({
  connection,
  scope
}: {
  connection: JiraCardConnection
  scope: ProviderHostScope
}) {
  const t = useTranslate()
  const mounted = useMountedRef()
  const [dialogOpen, setDialogOpen] = useState(false)
  const { testingId, testResultById, resetTestResults, handleTest } = useTaskTrackerConnectionTests(
    connection.test
  )
  const { checking, busy, unreachableNote, writeBlockedNote, status } = connection
  const connected = status?.connected === true
  const sites = status?.sites ?? []
  const siteCount = sites.length || (connected ? 1 : 0)
  const credentialCopy = connection.remote
    ? t(
        'auto.components.settings.task.tracker.integration.cards.2d60ec7921',
        'Connect a Jira Cloud site with an API token, or a self-hosted Jira with a personal access token or username and password. Credentials are sent to the selected remote runtime and stored there with runtime-supported encryption.'
      )
    : t(
        'auto.components.settings.task.tracker.integration.cards.977e360b71',
        'Connect a Jira Cloud site with an API token, or a self-hosted Jira with a personal access token or username and password. Credentials are stored locally and encrypted when local runtime storage supports it.'
      )

  const handleDisconnect = async (siteId?: string): Promise<void> => {
    try {
      await connection.disconnect(siteId)
      resetTestResults()
    } catch (error) {
      if (mounted.current) {
        toast.error(
          t('components.integrations.jira.disconnectFailed', "Couldn't disconnect Jira."),
          { description: errorMessage(error) }
        )
      }
    }
  }

  return (
    <IntegrationCardShell
      settingsSectionId={JIRA_INTEGRATION_SECTION_ID}
      icon={<JiraIcon className="size-5" />}
      name="Jira"
      description={
        connected
          ? t(
              siteCount === 1
                ? 'auto.components.settings.task.tracker.integration.cards.connectedSiteSingular'
                : 'auto.components.settings.task.tracker.integration.cards.connectedSitePlural',
              siteCount === 1 ? '{{count}} site connected' : '{{count}} sites connected',
              { count: siteCount }
            )
          : (unreachableNote ??
            (checking
              ? t(
                  'auto.components.settings.task.tracker.integration.cards.a1093a06c7',
                  'Checking Jira access before showing setup actions.'
                )
              : t(
                  'auto.components.settings.task.tracker.integration.cards.7ca5ffffdb',
                  'Browse, create, and start work from Jira Cloud issues.'
                )))
      }
      checking={checking}
      statusTone={connected ? 'connected' : 'attention'}
      statusLabel={
        connected
          ? t('auto.components.settings.jira.integration.card.statusConnected', 'Connected')
          : unreachableNote
            ? t('components.integrations.statusUnavailable', 'Unavailable')
            : t(
                'auto.components.settings.jira.integration.card.statusNotConnected',
                'Not connected'
              )
      }
      actions={
        !checking && !unreachableNote ? (
          <Button
            variant={connected ? 'outline' : 'default'}
            size="sm"
            disabled={busy || writeBlockedNote !== null}
            onClick={() => setDialogOpen(true)}
          >
            {connected
              ? t(
                  'auto.components.settings.task.tracker.integration.cards.60996beda6',
                  'Add Jira site'
                )
              : t(
                  'auto.components.settings.task.tracker.integration.cards.e2ff968276',
                  'Connect Jira'
                )}
          </Button>
        ) : null
      }
    >
      <IntegrationCardDetails>
        <UnsealedCredentialNotice
          protection={status?.credentialProtection ?? null}
          credentialName={t(
            'auto.components.settings.jira.integration.card.jiraTokenName',
            'Your Jira API token'
          )}
        />
        <TaskTrackerAccountScopeRow
          scope={scope}
          followsHostPicker={connection.host !== undefined}
        />
        {writeBlockedNote && !unreachableNote ? (
          <p className="text-xs text-muted-foreground">{writeBlockedNote}</p>
        ) : null}
        {connected && sites.length > 0 ? (
          <TaskTrackerConnectionList
            connections={sites.map((site) => ({
              id: site.id,
              title: site.displayName,
              subtitle: `${site.siteUrl}${site.email ? ` · ${site.email}` : ''}`
            }))}
            testingId={testingId}
            testResultById={testResultById}
            onTest={handleTest}
            onDisconnect={handleDisconnect}
            actionsDisabled={busy || writeBlockedNote !== null}
            footer={t(
              'auto.components.settings.task.tracker.integration.cards.8c20e76308',
              'Each connected Jira site has one token stored by the active runtime.'
            )}
          />
        ) : connected ? (
          <>
            <p className="text-xs text-muted-foreground">
              {t(
                'auto.components.settings.task.tracker.integration.cards.8b2408a8e5',
                'Jira is connected for this runtime. Re-check if the connected site list looks stale.'
              )}
            </p>
            <div className="flex items-center gap-2">
              <Button variant="ghost" size="sm" disabled={busy} onClick={connection.recheck}>
                {t(
                  'auto.components.settings.task.tracker.integration.cards.c90f2ef419',
                  'Re-check'
                )}
              </Button>
              <Button
                variant="ghost"
                size="sm"
                disabled={busy || writeBlockedNote !== null}
                onClick={() => void handleDisconnect()}
              >
                {t(
                  'auto.components.settings.task.tracker.integration.cards.disconnect_all',
                  'Disconnect'
                )}
              </Button>
            </div>
          </>
        ) : !checking ? (
          <>
            {!unreachableNote ? (
              <p className="text-xs text-muted-foreground">{credentialCopy}</p>
            ) : null}
            {connection.recheck ? (
              <Button variant="ghost" size="sm" disabled={busy} onClick={connection.recheck}>
                {t(
                  'auto.components.settings.task.tracker.integration.cards.c90f2ef419',
                  'Re-check'
                )}
              </Button>
            ) : null}
          </>
        ) : null}
      </IntegrationCardDetails>

      <JiraConnectDialog
        open={dialogOpen && !unreachableNote && !writeBlockedNote}
        onOpenChange={setDialogOpen}
        onConnected={resetTestResults}
        overlayClassName="z-[110]"
        contentClassName="z-[120]"
        host={connection.host}
      />
    </IntegrationCardShell>
  )
}
