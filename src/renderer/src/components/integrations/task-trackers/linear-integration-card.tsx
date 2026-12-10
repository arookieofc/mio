import { UnsealedCredentialNotice } from '../../provider-accounts/UnsealedCredentialNotice'
import { useState } from 'react'
import { LinearIcon } from '@/components/icons/LinearIcon'
import { LinearApiKeyDialog, type LinearApiKeyDialogHost } from './linear-api-key-dialog'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import {
  getProviderRuntimeContextKey,
  useEnvironmentRuntimeContextKey,
  useProviderRuntimeSessionValue
} from '@/runtime/hosts/observations/provider-runtime-context'
import { runtimeTargetEnvironmentId } from '@/runtime/rpc/targets/runtime-client-target'
import { getRuntimeEnvironmentRevision } from '@/runtime/rpc/environment-revisions/runtime-environment-revision'
import { defaultScopeHost } from '@/runtime/hosts/selection/default-creation-host'
import { useAppStore } from '@/store/index'
import {
  IntegrationCardDetails,
  IntegrationCardShell
} from '../presentation/integration-card-shell'
import { LinearAgentSkillInstallCta } from '../../skills/setup/linear-agent-skill-install-cta'
import { useProviderAccountScope } from '../../provider-accounts/use-provider-host-scope'
import { LINEAR_INTEGRATION_SECTION_ID } from './task-provider-integration-section-ids'
import { useTranslate } from '@/i18n/use-translate'
import { useMountedRef } from '@/hooks/useMountedRef'
import type { SettingsHostScope } from '../../settings/host-scope/settings-host-scope'
import type { ProviderHostScope } from '../../provider-accounts/provider-account-scope'
import type { LinearConnectionStatus } from '../../../../../shared/linear/workspace-types'
import { errorMessage } from '../../../../../shared/errors/error-message'
import { useHostLinearConnection } from './use-host-linear-connection'
import {
  TaskTrackerAccountScopeRow,
  TaskTrackerConnectionList,
  useTaskTrackerConnectionTests
} from './task-tracker-connections'

type LinearCardConnection = Omit<ReturnType<typeof useHostLinearConnection>, 'host'> & {
  host?: LinearApiKeyDialogHost
}

export function LinearIntegrationCard({
  hostScope
}: {
  hostScope?: SettingsHostScope
}): React.JSX.Element {
  return hostScope ? <PickedHostLinearCard scope={hostScope} /> : <DefaultHostLinearCard />
}

function PickedHostLinearCard({ scope }: { scope: SettingsHostScope }): React.JSX.Element {
  const environmentId = runtimeTargetEnvironmentId(scope.target)
  const hostContextKey = useEnvironmentRuntimeContextKey(environmentId)
  const revision = environmentId ? getRuntimeEnvironmentRevision(environmentId) : undefined
  return (
    <PickedHostLinearCardVisit
      key={`${hostContextKey}:${revision}:${scope.available}`}
      scope={scope}
      environmentId={environmentId}
    />
  )
}

function PickedHostLinearCardVisit({
  scope,
  environmentId
}: {
  scope: SettingsHostScope
  environmentId: string | null
}): React.JSX.Element {
  const t = useTranslate()
  const connection = useHostLinearConnection(environmentId, scope.available)
  const accountScope = useProviderAccountScope(scope.target)
  return (
    <LinearIntegrationCardView
      connection={connection}
      scope={{
        label: accountScope.label,
        description: t(
          'components.integrations.linear.settingsHostScope',
          'This host stores its own Linear credentials.'
        )
      }}
    />
  )
}

function DefaultHostLinearCard(): React.JSX.Element {
  const linearStatus = useAppStore((s) => s.linearStatus)
  const linearStatusChecked = useAppStore((s) => s.linearStatusChecked)
  const linearStatusContextKey = useAppStore((s) => s.linearStatusContextKey)
  const disconnectLinearWorkspace = useAppStore((s) => s.disconnectLinearWorkspace)
  const checkLinearConnection = useAppStore((s) => s.checkLinearConnection)
  const testLinearConnection = useAppStore((s) => s.testLinearConnection)
  const settings = useAppStore((s) => s.settings)

  const providerRuntimeContextKey = useProviderRuntimeSessionValue(() =>
    getProviderRuntimeContextKey(settings)
  )
  const contextMatches = linearStatusContextKey === providerRuntimeContextKey
  const accountScope = useProviderAccountScope(defaultScopeHost(settings))

  return (
    <LinearIntegrationCardView
      key={providerRuntimeContextKey}
      scope={accountScope}
      connection={{
        status: contextMatches ? linearStatus : null,
        checking: !contextMatches || !linearStatusChecked,
        busy: false,
        unreachableNote: null,
        writeBlockedNote: null,
        recheck: () => void checkLinearConnection(true),
        test: testLinearConnection,
        disconnect: disconnectLinearWorkspace
      }}
    />
  )
}

function LinearIntegrationCardView({
  connection,
  scope
}: {
  connection: LinearCardConnection
  scope: ProviderHostScope
}): React.JSX.Element {
  const t = useTranslate()
  const mounted = useMountedRef()
  const settings = useAppStore((state) => state.settings)
  const [dialogOpen, setDialogOpen] = useState(false)
  const { testingId, testResultById, resetTestResults, handleTest } = useTaskTrackerConnectionTests(
    connection.test
  )
  const { checking, busy, unreachableNote, writeBlockedNote, status } = connection
  const connected = status?.connected === true
  const workspaces: NonNullable<LinearConnectionStatus['workspaces']> = status?.workspaces ?? []

  const handleDisconnect = async (workspaceId: string): Promise<void> => {
    try {
      await connection.disconnect(workspaceId)
      resetTestResults()
    } catch (error) {
      if (mounted.current) {
        toast.error(
          t('components.integrations.linear.disconnectFailed', "Couldn't disconnect Linear."),
          { description: errorMessage(error) }
        )
      }
    }
  }

  return (
    <IntegrationCardShell
      settingsSectionId={LINEAR_INTEGRATION_SECTION_ID}
      icon={<LinearIcon className="size-5" />}
      name="Linear"
      description={
        connected
          ? t(
              workspaces.length === 1
                ? 'auto.components.settings.task.tracker.integration.cards.connectedWorkspaceSingular'
                : 'auto.components.settings.task.tracker.integration.cards.connectedWorkspacePlural',
              workspaces.length === 1
                ? '{{count}} workspace connected'
                : '{{count}} workspaces connected',
              { count: workspaces.length }
            )
          : (unreachableNote ??
            (checking
              ? t(
                  'auto.components.settings.task.tracker.integration.cards.fe9231215b',
                  'Checking Linear access before showing setup actions.'
                )
              : t(
                  'auto.components.settings.task.tracker.integration.cards.eae4a9f16b',
                  'Add Linear access to browse and link issues.'
                )))
      }
      checking={checking}
      statusTone={connected ? 'connected' : 'attention'}
      statusLabel={
        connected
          ? t(
              'auto.components.settings.task.tracker.integration.cards.statusConnected',
              'Connected'
            )
          : unreachableNote
            ? t('components.integrations.statusUnavailable', 'Unavailable')
            : t(
                'auto.components.settings.task.tracker.integration.cards.statusNotConnected',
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
                  'auto.components.settings.task.tracker.integration.cards.622c224082',
                  'Add workspace access'
                )
              : t(
                  'auto.components.settings.task.tracker.integration.cards.1a12e33fe5',
                  'Add Linear access'
                )}
          </Button>
        ) : null
      }
    >
      <IntegrationCardDetails>
        <TaskTrackerAccountScopeRow
          scope={scope}
          followsHostPicker={connection.host !== undefined}
        />
        {writeBlockedNote ? (
          <p className="text-xs text-muted-foreground">{writeBlockedNote}</p>
        ) : null}
        <UnsealedCredentialNotice
          protection={status?.credentialProtection ?? null}
          credentialName={t(
            'auto.components.settings.task.tracker.integration.cards.linearTokenName',
            'Your Linear API token'
          )}
        />
        {connected ? (
          <TaskTrackerConnectionList
            connections={workspaces.map((workspace) => ({
              id: workspace.id,
              title: workspace.organizationName,
              subtitle: `${workspace.displayName}${workspace.email ? ` · ${workspace.email}` : ''}`
            }))}
            testingId={testingId}
            testResultById={testResultById}
            onTest={handleTest}
            onDisconnect={handleDisconnect}
            actionsDisabled={busy || writeBlockedNote !== null}
            footer={t(
              'auto.components.settings.task.tracker.integration.cards.6224fe9d34',
              'Each connected Linear workspace has one key stored by the active runtime. Full-access keys can cover all teams the key owner can access; restricted keys can be replaced any time.'
            )}
          />
        ) : !checking ? (
          <>
            {unreachableNote ? null : (
              <p className="text-xs text-muted-foreground">
                {t(
                  'auto.components.settings.task.tracker.integration.cards.cef18762a2',
                  'Add access with a Personal API key from your Linear settings. Full-access keys can see every team the key owner can reach.'
                )}
              </p>
            )}
          </>
        ) : null}
        {!checking && connection.recheck && (!connected || connection.host !== undefined) ? (
          <Button variant="ghost" size="sm" disabled={busy} onClick={connection.recheck}>
            {t('auto.components.settings.task.tracker.integration.cards.c90f2ef419', 'Re-check')}
          </Button>
        ) : null}
        <LinearAgentSkillInstallCta settings={settings} />
      </IntegrationCardDetails>

      <LinearApiKeyDialog
        open={dialogOpen && !unreachableNote && !writeBlockedNote}
        onOpenChange={setDialogOpen}
        connectLabel="Add Linear access"
        onConnected={resetTestResults}
        overlayClassName="z-[110]"
        contentClassName="z-[120]"
        host={connection.host}
      />
    </IntegrationCardShell>
  )
}
