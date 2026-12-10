import { useCallback } from 'react'
import { toast } from 'sonner'
import { useTranslate } from '@/i18n/use-translate'
import { openAppHttpLink } from '@/lib/browser/navigation/app-http-link-open'
import { useAppStore } from '@/store/index'
import type { MagpieStatusSnapshot } from '../../../../../shared/magpie/magpie-types'
import { Badge } from '../../ui/badge'
import { Button } from '../../ui/button'
import { SettingsGroup } from '../section-layout/SettingsGroup'

type MagpieWebControlPlaneCardProps = {
  webState: MagpieStatusSnapshot['web'] | undefined
  binaryFound: boolean
  webBusy: boolean
  isLocalHost: boolean
  canOpenExternalBrowser: boolean
  onToggleWeb: () => void
}

export function MagpieWebControlPlaneCard({
  webState,
  binaryFound,
  webBusy,
  isLocalHost,
  canOpenExternalBrowser,
  onToggleWeb
}: MagpieWebControlPlaneCardProps): React.JSX.Element {
  const t = useTranslate()
  const openBrowserProfileTab = useAppStore((state) => state.openBrowserProfileTabInActiveWorkspace)
  const closeSettingsPage = useAppStore((state) => state.closeSettingsPage)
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
              disabled={webBusy || !binaryFound}
              onClick={onToggleWeb}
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
  )
}
