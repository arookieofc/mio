import { UnsealedCredentialNotice } from '../../provider-accounts/UnsealedCredentialNotice'
import { useState } from 'react'
import { JiraConnectDialog } from '@/components/integrations/task-trackers/jira-connect-dialog'
import { JiraIcon } from '@/components/icons/JiraIcon'
import { Button } from '@/components/ui/button'
import {
  getProviderRuntimeContextKey,
  hasRemoteProviderRuntime,
  useProviderRuntimeSessionGeneration
} from '@/runtime/hosts/observations/provider-runtime-context'
import { recomputeOn } from '@/lib/recompute-on'
import { defaultScopeHost } from '@/runtime/hosts/selection/default-creation-host'
import { useAppStore } from '@/store/index'
import {
  IntegrationCardDetails,
  IntegrationCardShell
} from '../presentation/integration-card-shell'
import { useProviderAccountScope } from '../../provider-accounts/use-provider-host-scope'
import { JIRA_INTEGRATION_SECTION_ID } from './task-provider-integration-section-ids'
import { useTranslate } from '@/i18n/use-translate'
import {
  TaskTrackerAccountScopeRow,
  TaskTrackerConnectionList,
  useTaskTrackerConnectionTests
} from './task-tracker-connections'

export function JiraIntegrationCard(): React.JSX.Element {
  const t = useTranslate()
  const jiraStatus = useAppStore((s) => s.jiraStatus)
  const jiraStatusChecked = useAppStore((s) => s.jiraStatusChecked)
  const jiraStatusContextKey = useAppStore((s) => s.jiraStatusContextKey)
  const checkJiraConnection = useAppStore((s) => s.checkJiraConnection)
  const disconnectJira = useAppStore((s) => s.disconnectJira)
  const testJiraConnection = useAppStore((s) => s.testJiraConnection)
  const settings = useAppStore((s) => s.settings)

  const [dialogOpen, setDialogOpen] = useState(false)
  const { testingId, testResultById, resetTestResults, handleTest } =
    useTaskTrackerConnectionTests(testJiraConnection)

  const providerRuntimeSessionGeneration = useProviderRuntimeSessionGeneration()
  const providerRuntimeContextKey = recomputeOn([providerRuntimeSessionGeneration], () =>
    getProviderRuntimeContextKey(settings)
  )
  const contextMatches = jiraStatusContextKey === providerRuntimeContextKey
  const checking = !contextMatches || !jiraStatusChecked
  const connected = contextMatches && jiraStatus.connected
  const sites = jiraStatus.sites ?? []
  const siteCount = sites.length || (connected ? 1 : 0)
  const accountScope = useProviderAccountScope(defaultScopeHost(settings))
  const credentialCopy = hasRemoteProviderRuntime(settings)
    ? t(
        'auto.components.settings.task.tracker.integration.cards.2d60ec7921',
        'Connect a Jira Cloud site with an API token, or a self-hosted Jira with a personal access token or username and password. Credentials are sent to the selected remote runtime and stored there with runtime-supported encryption.'
      )
    : t(
        'auto.components.settings.task.tracker.integration.cards.977e360b71',
        'Connect a Jira Cloud site with an API token, or a self-hosted Jira with a personal access token or username and password. Credentials are stored locally and encrypted when local runtime storage supports it.'
      )

  const handleDisconnect = async (siteId?: string): Promise<void> => {
    await disconnectJira(siteId)
    resetTestResults()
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
          : checking
            ? t(
                'auto.components.settings.task.tracker.integration.cards.a1093a06c7',
                'Checking Jira access before showing setup actions.'
              )
            : t(
                'auto.components.settings.task.tracker.integration.cards.7ca5ffffdb',
                'Browse, create, and start work from Jira Cloud issues.'
              )
      }
      checking={checking}
      statusTone={connected ? 'connected' : 'attention'}
      statusLabel={
        connected
          ? t('auto.components.settings.jira.integration.card.statusConnected', 'Connected')
          : t('auto.components.settings.jira.integration.card.statusNotConnected', 'Not connected')
      }
      actions={
        !checking ? (
          <Button
            variant={connected ? 'outline' : 'default'}
            size="sm"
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
          protection={jiraStatus.credentialProtection ?? null}
          credentialName={t(
            'auto.components.settings.jira.integration.card.jiraTokenName',
            'Your Jira API token'
          )}
        />
        <TaskTrackerAccountScopeRow scope={accountScope} />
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
              <Button variant="ghost" size="sm" onClick={() => void checkJiraConnection()}>
                {t(
                  'auto.components.settings.task.tracker.integration.cards.c90f2ef419',
                  'Re-check'
                )}
              </Button>
              <Button variant="ghost" size="sm" onClick={() => void handleDisconnect()}>
                {t(
                  'auto.components.settings.task.tracker.integration.cards.disconnect_all',
                  'Disconnect'
                )}
              </Button>
            </div>
          </>
        ) : !checking ? (
          <>
            <p className="text-xs text-muted-foreground">{credentialCopy}</p>
            <Button variant="ghost" size="sm" onClick={() => void checkJiraConnection()}>
              {t('auto.components.settings.task.tracker.integration.cards.c90f2ef419', 'Re-check')}
            </Button>
          </>
        ) : null}
      </IntegrationCardDetails>

      <JiraConnectDialog
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        onConnected={resetTestResults}
        overlayClassName="z-[110]"
        contentClassName="z-[120]"
      />
    </IntegrationCardShell>
  )
}
