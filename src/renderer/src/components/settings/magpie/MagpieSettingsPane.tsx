import { useCallback } from 'react'
import { toast } from 'sonner'
import { useTranslate } from '@/i18n/use-translate'
import { openAppHttpLink } from '@/lib/browser/navigation/app-http-link-open'
import { useAppStore } from '@/store/index'
import type { RuntimeClientTarget } from '../../../../../shared/remote-runtime/host-catalog/runtime-client-target'
import { Badge } from '../../ui/badge'
import { Button } from '../../ui/button'
import { SettingsGroup } from '../section-layout/SettingsGroup'
import { MagpieAgentsCard } from './MagpieAgentsCard'
import { MagpieModelsCard } from './MagpieModelsCard'
import { MagpieUsageQuotasCard } from './MagpieUsageQuotasCard'
import { useMagpieSettingsData } from './use-magpie-settings-data'

const DEFAULT_MAGPIE_ENDPOINT = 'http://127.0.0.1:3425'

type MagpieSettingsPaneProps = {
  target: RuntimeClientTarget
  isWebClient: boolean
}

export function MagpieSettingsPane({
  target,
  isWebClient
}: MagpieSettingsPaneProps): React.JSX.Element {
  const t = useTranslate()
  const openBrowserProfileTab = useAppStore((state) => state.openBrowserProfileTabInActiveWorkspace)
  const closeSettingsPage = useAppStore((state) => state.closeSettingsPage)
  const data = useMagpieSettingsData(target)

  const isLocalHost = target.kind === 'local'
  const canOpenExternalBrowser =
    !isWebClient && isLocalHost && typeof window.api?.shell?.openUrl === 'function'
  const webState = data.status?.web
  const webEndpoint = webState?.port ? `http://127.0.0.1:${webState.port}` : null

  const handleOpenInMioTab = useCallback(async () => {
    const webUrl = webState?.url
    if (!webUrl) {
      return
    }
    if (await openBrowserProfileTab(webUrl, null)) {
      closeSettingsPage()
    } else {
      toast.error(
        t('settings.magpie.web.openTabFailed', 'Open a workspace to view Magpie Web UI in a tab.')
      )
    }
  }, [closeSettingsPage, openBrowserProfileTab, t, webState?.url])

  const handleOpenExternal = useCallback(() => {
    const webUrl = webState?.url
    if (!webUrl || !canOpenExternalBrowser) {
      return
    }
    openAppHttpLink(webUrl, { destination: 'system' })
  }, [canOpenExternalBrowser, webState?.url])

  return (
    <div className="space-y-6">
      <SettingsGroup
        title={t('settings.magpie.gateway.title', 'Gateway connection')}
        description={t(
          'settings.magpie.gateway.description',
          'Read-only discovery of your local Magpie gateway process and CLI binary.'
        )}
        action={
          <div className="flex items-center gap-2">
            <Button
              size="sm"
              variant={data.status?.gateway.managedByMio ? 'outline' : 'default'}
              disabled={
                data.gatewayBusy ||
                !data.status?.binary.found ||
                (data.gatewayReachable && !data.status?.gateway.managedByMio)
              }
              title={
                data.gatewayReachable && !data.status?.gateway.managedByMio
                  ? t(
                      'settings.magpie.gateway.externalManaged',
                      'This gateway is served by an external Magpie process and cannot be stopped from Mio.'
                    )
                  : undefined
              }
              onClick={() => void data.toggleGatewayControlPlane()}
            >
              {data.status?.gateway.managedByMio
                ? t('settings.magpie.gateway.stop', 'Stop Gateway')
                : t('settings.magpie.gateway.start', 'Start Gateway')}
            </Button>
            <Button
              size="sm"
              variant="outline"
              disabled={data.statusLoading}
              onClick={data.refresh}
            >
              {t('settings.magpie.actions.refresh', 'Refresh')}
            </Button>
          </div>
        }
      >
        <div className="space-y-2 py-3 text-xs">
          {data.statusError ? (
            <p role="alert" className="text-destructive">
              {data.statusError}
            </p>
          ) : (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-muted-foreground">
                  {t('settings.magpie.gateway.statusLabel', 'Gateway status')}
                </span>
                <div className="flex items-center gap-2">
                  <Badge variant={data.gatewayReachable ? 'default' : 'secondary'}>
                    {data.statusLoading
                      ? t('settings.magpie.gateway.checking', 'Checking...')
                      : data.gatewayReachable
                        ? t('settings.magpie.gateway.connected', 'Connected')
                        : t('settings.magpie.gateway.unreachable', 'Not running')}
                  </Badge>
                  {data.status?.gateway.version ? (
                    <Badge variant="outline">v{data.status.gateway.version}</Badge>
                  ) : null}
                  {data.status?.gateway.role ? (
                    <Badge variant="secondary">
                      {t('settings.magpie.gateway.roleValue', 'role {{role}}', {
                        role: data.status.gateway.role
                      })}
                    </Badge>
                  ) : null}
                  {data.status?.gateway.pid ? (
                    <span className="font-mono text-muted-foreground">
                      {t('settings.magpie.gateway.pidValue', 'PID {{pid}}', {
                        pid: data.status.gateway.pid
                      })}
                    </span>
                  ) : null}
                  {data.status?.gateway.managedByMio ? (
                    <Badge variant="outline">
                      {t('settings.magpie.gateway.managedByMio', 'Managed by Mio')}
                    </Badge>
                  ) : null}
                </div>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-muted-foreground">
                  {t('settings.magpie.gateway.endpointLabel', 'Configured endpoint')}
                </span>
                <code className="font-mono">
                  {data.status?.gateway.baseUrl ?? DEFAULT_MAGPIE_ENDPOINT}
                </code>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-muted-foreground">
                  {t('settings.magpie.gateway.binaryLabel', 'Magpie CLI')}
                </span>
                <code className="max-w-md truncate font-mono">
                  {data.status?.binary.path ??
                    t('settings.magpie.gateway.binaryMissing', 'Not found')}
                </code>
              </div>
              {!data.gatewayReachable && data.status?.gateway.error ? (
                <p className="text-muted-foreground">
                  {t(
                    'settings.magpie.gateway.offlineHint',
                    'Start Magpie desktop or run `magpie serve` to view models, quotas, and usage. ({{error}})',
                    { error: data.status.gateway.error }
                  )}
                </p>
              ) : null}
            </>
          )}
        </div>
      </SettingsGroup>

      <SettingsGroup
        title={t('settings.magpie.web.title', 'Web Control Plane')}
        description={t(
          'settings.magpie.web.description',
          'Start Magpie Web UI on demand to inspect requests, providers, or routing rules.'
        )}
      >
        <div className="space-y-3 py-3 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Badge variant={webState?.running ? 'default' : 'secondary'}>
                {webState?.running
                  ? t('settings.magpie.web.running', 'Running')
                  : t('settings.magpie.web.stopped', 'Stopped')}
              </Badge>
              {webEndpoint ? (
                <span className="font-mono text-muted-foreground">{webEndpoint}</span>
              ) : null}
              {webState?.pid ? (
                <span className="font-mono text-muted-foreground">
                  {t('settings.magpie.web.pid', 'PID {{pid}}', { pid: webState.pid })}
                </span>
              ) : null}
            </div>
            <div className="flex flex-wrap items-center gap-2">
              <Button
                size="sm"
                variant={webState?.running ? 'outline' : 'default'}
                disabled={data.webBusy || !data.status?.binary.found}
                onClick={() => void data.toggleWebControlPlane()}
              >
                {webState?.running
                  ? t('settings.magpie.web.stop', 'Stop Web UI')
                  : t('settings.magpie.web.start', 'Start Web UI')}
              </Button>
              {webState?.running && webState.url ? (
                <>
                  <Button
                    size="sm"
                    variant="secondary"
                    disabled={!isLocalHost}
                    onClick={() => void handleOpenInMioTab()}
                  >
                    {t('settings.magpie.web.openInMio', 'Open in Mio Tab')}
                  </Button>
                  {canOpenExternalBrowser ? (
                    <Button size="sm" variant="ghost" onClick={handleOpenExternal}>
                      {t('settings.magpie.web.openExternal', 'Open in Browser')}
                    </Button>
                  ) : null}
                </>
              ) : null}
            </div>
          </div>
          {!isLocalHost ? (
            <p className="text-muted-foreground">
              {t(
                'settings.magpie.web.remoteLoopbackNote',
                'Loopback Web UI links on a remote server stay on that host and cannot be opened directly from this window.'
              )}
            </p>
          ) : null}
          {webState?.error ? (
            <p role="alert" className="text-destructive">
              {webState.error}
            </p>
          ) : null}
        </div>
      </SettingsGroup>

      <MagpieAgentsCard
        agents={data.agents}
        models={data.models}
        loading={data.agentsLoading}
        error={data.agentsError}
        busyAgent={data.agentActionBusy}
        onSetModel={(agent, model) => void data.setAgentModel(agent, model)}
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
          <MagpieModelsCard
            models={data.models}
            loading={data.modelsLoading}
            error={data.modelsError}
          />
        </>
      ) : null}
    </div>
  )
}
