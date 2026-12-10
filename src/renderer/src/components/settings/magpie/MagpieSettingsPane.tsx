import type { RuntimeClientTarget } from '../../../../../shared/remote-runtime/host-catalog/runtime-client-target'
import { MagpieAgentsCard } from './MagpieAgentsCard'
import { MagpieGatewayStatusCard } from './MagpieGatewayStatusCard'
import { MagpieGroupsCard } from './MagpieGroupsCard'
import { MagpieModelsCard } from './MagpieModelsCard'
import { MagpieProfilesCard } from './MagpieProfilesCard'
import { MagpieUsageQuotasCard } from './MagpieUsageQuotasCard'
import { MagpieWebControlPlaneCard } from './MagpieWebControlPlaneCard'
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
