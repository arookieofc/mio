import { useState } from 'react'
import type { RuntimeClientTarget } from '../../../../../shared/remote-runtime/host-catalog/runtime-client-target'
import { MagpieAccountsCard } from './MagpieAccountsCard'
import { MagpieAgentsCard } from './MagpieAgentsCard'
import { MagpieGatewayStatusCard } from './MagpieGatewayStatusCard'
import { MagpieGroupsCard } from './MagpieGroupsCard'
import { MagpieLogsCard } from './MagpieLogsCard'
import { MagpieModelsCard } from './MagpieModelsCard'
import { MagpieProfilesCard } from './MagpieProfilesCard'
import { MagpieProvidersCard } from './MagpieProvidersCard'
import { MagpieRequestsCard } from './MagpieRequestsCard'
import { MagpieSessionsCard, useMagpieSessionsDays } from './MagpieSessionsCard'
import { MagpieUsageQuotasCard } from './MagpieUsageQuotasCard'
import { MagpieWebControlPlaneCard } from './MagpieWebControlPlaneCard'
import { useMagpieAccountsData } from './use-magpie-accounts-data'
import { useMagpieLogsData, useMagpieSessionsData } from './use-magpie-insights-data'
import { useMagpieProvidersData } from './use-magpie-providers-data'
import { useMagpieRequestsData } from './use-magpie-requests-data'
import { useMagpieSettingsData } from './use-magpie-settings-data'

type MagpieSettingsPaneProps = {
  target: RuntimeClientTarget
  isWebClient: boolean
}

export function MagpieSettingsPane({
  target,
  isWebClient
}: MagpieSettingsPaneProps): React.JSX.Element {
  const data = useMagpieSettingsData(target)
  const accountsData = useMagpieAccountsData(target, data.refreshNonce)
  const providersData = useMagpieProvidersData(target, data.refreshNonce, data.refresh)
  const [sessionDays, setSessionDays] = useMagpieSessionsDays()
  const sessionsData = useMagpieSessionsData(target, data.refreshNonce, sessionDays)
  const requestsData = useMagpieRequestsData(
    target,
    data.refreshNonce,
    data.liveRefresh,
    data.liveTick
  )
  const [logsOpen, setLogsOpen] = useState(false)
  const [logsLiveTail, setLogsLiveTail] = useState(false)
  const logsData = useMagpieLogsData(target, data.refreshNonce, {
    isOpen: logsOpen,
    liveTail: logsLiveTail
  })

  const isLocalHost = target.kind === 'local'
  const canOpenExternalBrowser =
    !isWebClient && isLocalHost && typeof window.api?.shell?.openUrl === 'function'

  return (
    <div className="space-y-6">
      <MagpieGatewayStatusCard
        status={data.status}
        statusError={data.statusError}
        statusLoading={data.statusLoading}
        gatewayReachable={data.gatewayReachable}
        gatewayBusy={data.gatewayBusy}
        liveRefresh={data.liveRefresh}
        onLiveRefreshChange={data.setLiveRefresh}
        onToggleGateway={() => void data.toggleGatewayControlPlane()}
        onRefresh={data.refresh}
      />

      <MagpieWebControlPlaneCard
        target={target}
        webState={data.status?.web}
        binaryFound={Boolean(data.status?.binary.found)}
        webBusy={data.webBusy}
        isWebClient={isWebClient}
        canOpenExternalBrowser={canOpenExternalBrowser}
        onToggleWeb={() => void data.toggleWebControlPlane()}
      />

      <MagpieProfilesCard
        profiles={data.profiles}
        loading={data.profilesLoading}
        error={data.profilesError}
        busyKey={data.profileActionBusy}
        onSave={(name) => void data.saveProfile(name)}
        onApply={(name) => void data.applyProfile(name)}
        onDelete={(name) => void data.deleteProfile(name)}
      />

      <MagpieAccountsCard
        target={target}
        accounts={accountsData.accounts}
        loading={accountsData.accountsLoading}
        error={accountsData.accountsError}
        busyKey={accountsData.accountActionBusy}
        onSwitch={(agent, switchTarget) => void accountsData.switchAccount(agent, switchTarget)}
        onForget={(agent, forgetTarget) => void accountsData.forgetAccount(agent, forgetTarget)}
        onRefresh={() => void accountsData.refreshAccounts()}
        onAccountsUpdated={accountsData.setAccounts}
      />

      <MagpieProvidersCard
        providers={providersData.providers}
        loading={providersData.providersLoading}
        error={providersData.providersError}
        presets={providersData.presets}
        presetsLoading={providersData.presetsLoading}
        busyKey={providersData.providerActionBusy}
        testResultsById={providersData.testResultsById}
        onLoadPresets={() => void providersData.loadPresets()}
        onAddProvider={providersData.addProvider}
        onToggleEnabled={(id, enabled) => void providersData.toggleProviderEnabled(id, enabled)}
        onUpdateKey={providersData.updateProviderKey}
        onTestProvider={(id) => void providersData.testProvider(id)}
        onDeleteProvider={providersData.deleteProvider}
      />

      <MagpieSessionsCard
        sessions={sessionsData.sessions}
        loading={sessionsData.sessionsLoading}
        error={sessionsData.sessionsError}
        onDaysChange={setSessionDays}
      />

      <MagpieLogsCard
        logs={logsData.logs}
        loading={logsData.logsLoading}
        error={logsData.logsError}
        open={logsOpen}
        liveTail={logsLiveTail}
        streamConnected={logsData.streamConnected}
        onOpenChange={setLogsOpen}
        onLiveTailChange={setLogsLiveTail}
        onRefresh={logsData.refreshLogs}
      />

      <MagpieAgentsCard
        agents={data.agents}
        models={data.models}
        loading={data.agentsLoading}
        error={data.agentsError}
        busyAgent={data.agentActionBusy}
        onSetModel={(agent, model, effort) => void data.setAgentModel(agent, model, effort)}
        onDisconnect={(agent) => void data.disconnectAgent(agent)}
      />

      {data.gatewayReachable ? (
        <>
          <MagpieUsageQuotasCard
            period={data.period}
            onPeriodChange={data.setPeriod}
            usage={data.usage}
            quotas={data.quotas}
            usageLoading={data.usageLoading}
            quotasLoading={data.quotasLoading}
            usageError={data.usageError}
            quotasError={data.quotasError}
          />
          <MagpieRequestsCard
            window={requestsData.window}
            requests={requestsData.requests}
            loading={requestsData.requestsLoading}
            error={requestsData.requestsError}
            onWindowChange={requestsData.setWindow}
            onRefresh={requestsData.refreshRequests}
          />
          <MagpieGroupsCard
            groups={data.groups}
            hiddenGroupIds={data.hiddenGroupIds}
            catalogModels={data.models ?? []}
            loading={data.groupsLoading}
            error={data.groupsError}
            busyKey={data.groupActionBusy}
            onFetchDetail={data.fetchGroupDetail}
            onCreateGroup={data.addGroup}
            onUpdateGroup={data.updateGroup}
            onDeleteGroup={data.deleteGroup}
            onRestoreGroup={data.restoreGroup}
            onAddRule={data.addGroupRule}
            onDeleteRule={data.deleteGroupRule}
            onMoveRule={data.moveGroupRule}
          />
          <MagpieModelsCard
            models={data.models}
            loading={data.modelsLoading}
            error={data.modelsError}
            syncBusy={data.syncBusy}
            onSync={() => void data.syncCatalog()}
          />
        </>
      ) : null}
    </div>
  )
}
