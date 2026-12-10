import type { RuntimeClientTarget } from '../../../../../shared/remote-runtime/host-catalog/runtime-client-target'
import { MagpieAccountsCard } from './MagpieAccountsCard'
import { MagpieAgentsCard } from './MagpieAgentsCard'
import { MagpieGatewayStatusCard } from './MagpieGatewayStatusCard'
import { MagpieGroupsCard } from './MagpieGroupsCard'
import { MagpieLogsCard } from './MagpieLogsCard'
import { MagpieModelsCard } from './MagpieModelsCard'
import { MagpieProfilesCard } from './MagpieProfilesCard'
import { MagpieProvidersCard } from './MagpieProvidersCard'
import { MagpieSessionsCard, useMagpieSessionsDays } from './MagpieSessionsCard'
import { MagpieUsageQuotasCard } from './MagpieUsageQuotasCard'
import { MagpieWebControlPlaneCard } from './MagpieWebControlPlaneCard'
import { useMagpieAccountsData } from './use-magpie-accounts-data'
import {
  useMagpieLogsData,
  useMagpieProvidersData,
  useMagpieSessionsData
} from './use-magpie-insights-data'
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
  const providersData = useMagpieProvidersData(target, data.refreshNonce)
  const [sessionDays, setSessionDays] = useMagpieSessionsDays()
  const sessionsData = useMagpieSessionsData(target, data.refreshNonce, sessionDays)
  const logsData = useMagpieLogsData(target, data.refreshNonce)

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
        onToggleGateway={() => void data.toggleGatewayControlPlane()}
        onRefresh={data.refresh}
      />

      <MagpieWebControlPlaneCard
        webState={data.status?.web}
        binaryFound={Boolean(data.status?.binary.found)}
        webBusy={data.webBusy}
        isLocalHost={isLocalHost}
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
        accounts={accountsData.accounts}
        loading={accountsData.accountsLoading}
        error={accountsData.accountsError}
        busyKey={accountsData.accountActionBusy}
        onSwitch={(agent, target) => void accountsData.switchAccount(agent, target)}
        onRefresh={() => void accountsData.refreshAccounts()}
      />

      <MagpieProvidersCard
        providers={providersData.providers}
        loading={providersData.providersLoading}
        error={providersData.providersError}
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
          <MagpieGroupsCard
            groups={data.groups}
            loading={data.groupsLoading}
            error={data.groupsError}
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
