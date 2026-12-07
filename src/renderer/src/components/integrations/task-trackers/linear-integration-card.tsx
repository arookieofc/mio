import { UnsealedCredentialNotice } from '../../provider-accounts/UnsealedCredentialNotice'
import { useState } from 'react'
import { LinearIcon } from '@/components/icons/LinearIcon'
import { LinearApiKeyDialog } from '@/components/integrations/task-trackers/linear-api-key-dialog'
import { Button } from '@/components/ui/button'
import {
  getProviderRuntimeContextKey,
  useProviderRuntimeSessionGeneration
} from '@/runtime/hosts/observations/provider-runtime-context'
import { recomputeOn } from '@/lib/recompute-on'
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
import {
  TaskTrackerAccountScopeRow,
  TaskTrackerConnectionList,
  useTaskTrackerConnectionTests
} from './task-tracker-connections'

export function LinearIntegrationCard(): React.JSX.Element {
  const t = useTranslate()
  const linearStatus = useAppStore((s) => s.linearStatus)
  const linearStatusChecked = useAppStore((s) => s.linearStatusChecked)
  const linearStatusContextKey = useAppStore((s) => s.linearStatusContextKey)
  const disconnectLinear = useAppStore((s) => s.disconnectLinear)
  const disconnectLinearWorkspace = useAppStore((s) => s.disconnectLinearWorkspace)
  const checkLinearConnection = useAppStore((s) => s.checkLinearConnection)
  const testLinearConnection = useAppStore((s) => s.testLinearConnection)
  const settings = useAppStore((s) => s.settings)

  const [dialogOpen, setDialogOpen] = useState(false)
  const { testingId, testResultById, resetTestResults, handleTest } =
    useTaskTrackerConnectionTests(testLinearConnection)

  const providerRuntimeSessionGeneration = useProviderRuntimeSessionGeneration()
  const providerRuntimeContextKey = recomputeOn([providerRuntimeSessionGeneration], () =>
    getProviderRuntimeContextKey(settings)
  )
  const contextMatches = linearStatusContextKey === providerRuntimeContextKey
  const checking = !contextMatches || !linearStatusChecked
  const connected = contextMatches && linearStatus.connected
  const workspaces = linearStatus.workspaces ?? []
  const accountScope = useProviderAccountScope(defaultScopeHost(settings))

  const handleDisconnect = async (workspaceId?: string): Promise<void> => {
    await (workspaceId ? disconnectLinearWorkspace(workspaceId) : disconnectLinear())
    resetTestResults()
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
          : checking
            ? t(
                'auto.components.settings.task.tracker.integration.cards.fe9231215b',
                'Checking Linear access before showing setup actions.'
              )
            : t(
                'auto.components.settings.task.tracker.integration.cards.eae4a9f16b',
                'Add Linear access to browse and link issues.'
              )
      }
      checking={checking}
      statusTone={connected ? 'connected' : 'attention'}
      statusLabel={
        connected
          ? t(
              'auto.components.settings.task.tracker.integration.cards.statusConnected',
              'Connected'
            )
          : t(
              'auto.components.settings.task.tracker.integration.cards.statusNotConnected',
              'Not connected'
            )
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
        <TaskTrackerAccountScopeRow scope={accountScope} />
        <UnsealedCredentialNotice
          protection={linearStatus.credentialProtection ?? null}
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
            footer={t(
              'auto.components.settings.task.tracker.integration.cards.6224fe9d34',
              'Each connected Linear workspace has one key stored by the active runtime. Full-access keys can cover all teams the key owner can access; restricted keys can be replaced any time.'
            )}
          />
        ) : !checking ? (
          <>
            <p className="text-xs text-muted-foreground">
              {t(
                'auto.components.settings.task.tracker.integration.cards.cef18762a2',
                'Add access with a Personal API key from your Linear settings. Full-access keys can see every team the key owner can reach.'
              )}
            </p>
            <Button variant="ghost" size="sm" onClick={() => void checkLinearConnection(true)}>
              {t('auto.components.settings.task.tracker.integration.cards.c90f2ef419', 'Re-check')}
            </Button>
          </>
        ) : null}
        <LinearAgentSkillInstallCta settings={settings} />
      </IntegrationCardDetails>

      <LinearApiKeyDialog
        open={dialogOpen}
        onOpenChange={setDialogOpen}
        connectLabel="Add Linear access"
        onConnected={resetTestResults}
        overlayClassName="z-[110]"
        contentClassName="z-[120]"
      />
    </IntegrationCardShell>
  )
}
