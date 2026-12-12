import { useTranslate } from '@/i18n/use-translate'
import type { MagpieStatusSnapshot } from '../../../../../shared/magpie/magpie-types'
import { Badge } from '../../ui/badge'
import { Button } from '../../ui/button'
import { Switch } from '../../ui/switch'
import { SettingsGroup } from '../section-layout/SettingsGroup'

const DEFAULT_MAGPIE_ENDPOINT = 'http://127.0.0.1:3425'

type MagpieGatewayStatusCardProps = {
  status: MagpieStatusSnapshot | null
  statusError: string | null
  statusLoading: boolean
  gatewayReachable: boolean
  gatewayBusy: boolean
  liveRefresh: boolean
  onLiveRefreshChange: (enabled: boolean) => void
  onToggleGateway: () => void
  onRefresh: () => void
}

export function MagpieGatewayStatusCard({
  status,
  statusError,
  statusLoading,
  gatewayReachable,
  gatewayBusy,
  liveRefresh,
  onLiveRefreshChange,
  onToggleGateway,
  onRefresh
}: MagpieGatewayStatusCardProps): React.JSX.Element {
  const t = useTranslate()

  return (
    <SettingsGroup
      title={t('settings.magpie.gateway.title', 'Gateway connection')}
      description={t(
        'settings.magpie.gateway.description',
        'Discovery, lifecycle, and live telemetry for your Magpie gateway process and CLI binary.'
      )}
      wrapAction
      action={
        <div className="flex flex-wrap items-center gap-2">
          <label className="flex items-center gap-1.5 text-xs text-muted-foreground">
            <Switch
              size="compact"
              checked={liveRefresh}
              onCheckedChange={onLiveRefreshChange}
              aria-label={t('settings.magpie.actions.live', 'Live updates')}
            />
            {t('settings.magpie.actions.live', 'Live updates')}
          </label>
          <Button
            size="sm"
            variant={status?.gateway.managedByMio ? 'outline' : 'default'}
            disabled={
              gatewayBusy ||
              !status?.binary.found ||
              (gatewayReachable && !status?.gateway.managedByMio)
            }
            title={
              gatewayReachable && !status?.gateway.managedByMio
                ? t(
                    'settings.magpie.gateway.externalManaged',
                    'This gateway is served by an external Magpie process and cannot be stopped from Mio.'
                  )
                : undefined
            }
            onClick={onToggleGateway}
          >
            {status?.gateway.managedByMio
              ? t('settings.magpie.gateway.stop', 'Stop Gateway')
              : t('settings.magpie.gateway.start', 'Start Gateway')}
          </Button>
          <Button size="sm" variant="outline" disabled={statusLoading} onClick={onRefresh}>
            {t('settings.magpie.actions.refresh', 'Refresh')}
          </Button>
        </div>
      }
    >
      <div className="space-y-2 py-3 text-xs">
        {statusError ? (
          <p role="alert" className="text-destructive">
            {statusError}
          </p>
        ) : (
          <>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-muted-foreground">
                {t('settings.magpie.gateway.statusLabel', 'Gateway status')}
              </span>
              <div className="flex items-center gap-2">
                <Badge variant={gatewayReachable ? 'default' : 'secondary'}>
                  {statusLoading
                    ? t('settings.magpie.gateway.checking', 'Checking...')
                    : gatewayReachable
                      ? t('settings.magpie.gateway.connected', 'Connected')
                      : t('settings.magpie.gateway.unreachable', 'Not running')}
                </Badge>
                {status?.gateway.version ? (
                  <Badge variant="outline">v{status.gateway.version}</Badge>
                ) : null}
                {status?.gateway.role ? (
                  <Badge variant="secondary">
                    {t('settings.magpie.gateway.roleValue', 'role {{role}}', {
                      role: status.gateway.role
                    })}
                  </Badge>
                ) : null}
                {status?.gateway.pid ? (
                  <span className="font-mono text-muted-foreground">
                    {t('settings.magpie.gateway.pidValue', 'PID {{pid}}', {
                      pid: status.gateway.pid
                    })}
                  </span>
                ) : null}
                {status?.gateway.managedByMio ? (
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
                {status?.gateway.baseUrl ?? DEFAULT_MAGPIE_ENDPOINT}
              </code>
            </div>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="text-muted-foreground">
                {t('settings.magpie.gateway.binaryLabel', 'Magpie CLI')}
              </span>
              <code className="max-w-md truncate font-mono">
                {status?.binary.path ?? t('settings.magpie.gateway.binaryMissing', 'Not found')}
              </code>
            </div>
            {!gatewayReachable && status?.gateway.error ? (
              <p className="text-muted-foreground">
                {t(
                  'settings.magpie.gateway.offlineHint',
                  'Start Magpie desktop or run `magpie serve` to view models, quotas, and usage. ({{error}})',
                  { error: status.gateway.error }
                )}
              </p>
            ) : null}
          </>
        )}
      </div>
    </SettingsGroup>
  )
}
