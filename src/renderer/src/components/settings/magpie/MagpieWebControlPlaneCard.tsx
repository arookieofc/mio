import { useCallback, useState } from 'react'
import { toast } from 'sonner'
import { useTranslate } from '@/i18n/use-translate'
import { openAppHttpLink } from '@/lib/browser/navigation/app-http-link-open'
import {
  ensureServerLoopbackForward,
  openServerLoopbackInSystemBrowser
} from '@/lib/workspace-ports/server-port-forward-open'
import { serverSshForwardTargetId } from '@/lib/workspace-ports/server-port-forward-support'
import { forwardedTargetForRemoteUrl } from '@/lib/workspace-ports/workspace-port-urls'
import { useRuntimeEnvironmentCapability } from '@/runtime/rpc/compatibility/use-runtime-environment-capability'
import { useAppStore } from '@/store/index'
import type { MagpieStatusSnapshot } from '../../../../../shared/magpie/magpie-types'
import type { RuntimeClientTarget } from '../../../../../shared/remote-runtime/host-catalog/runtime-client-target'
import { NETWORK_PORT_FORWARD_RUNTIME_CAPABILITY } from '../../../../../shared/remote-runtime/protocol/workspace-ports-runtime-capabilities'
import type { PortForwardEntry } from '../../../../../shared/remote-runtime/ssh/ssh-types'
import { Badge } from '../../ui/badge'
import { Button } from '../../ui/button'
import { SettingsGroup } from '../section-layout/SettingsGroup'

const NO_FORWARDS: readonly PortForwardEntry[] = []

type MagpieWebControlPlaneCardProps = {
  target: RuntimeClientTarget
  webState: MagpieStatusSnapshot['web'] | undefined
  binaryFound: boolean
  webBusy: boolean
  isWebClient: boolean
  canOpenExternalBrowser: boolean
  onToggleWeb: () => void
}

async function runRemoteTabOpen(args: {
  webUrl: string
  environmentId: string
  activeWorktreeId: string | null
  createBrowserTab: ReturnType<typeof useAppStore.getState>['createBrowserTab']
  closeSettingsPage: () => void
  onBusyChange: (busy: boolean) => void
  openTabFailedMessage: string
  tabTitle: string
}): Promise<void> {
  args.onBusyChange(true)
  try {
    const ensured = await ensureServerLoopbackForward(args.webUrl, args.environmentId, null)
    if (!ensured) {
      return
    }
    if (!args.activeWorktreeId) {
      toast.error(args.openTabFailedMessage)
      return
    }
    args.createBrowserTab(args.activeWorktreeId, ensured.url, {
      activate: true,
      browserRuntimeEnvironmentId: null,
      sessionProfileId: null,
      title: args.tabTitle
    })
    args.closeSettingsPage()
  } finally {
    args.onBusyChange(false)
  }
}

export function MagpieWebControlPlaneCard({
  target,
  webState,
  binaryFound,
  webBusy,
  isWebClient,
  canOpenExternalBrowser,
  onToggleWeb
}: MagpieWebControlPlaneCardProps): React.JSX.Element {
  const t = useTranslate()
  const [tunnelBusy, setTunnelBusy] = useState(false)
  const openBrowserProfileTab = useAppStore((state) => state.openBrowserProfileTabInActiveWorkspace)
  const createBrowserTab = useAppStore((state) => state.createBrowserTab)
  const activeWorktreeId = useAppStore((state) => state.activeWorktreeId)
  const closeSettingsPage = useAppStore((state) => state.closeSettingsPage)

  const isLocalHost = target.kind === 'local'
  const environmentId = target.kind === 'environment' ? target.environmentId : null
  const sshTargetId = environmentId ? serverSshForwardTargetId(environmentId) : null
  const sshConnected = useAppStore(
    (s) => sshTargetId !== null && s.sshConnectionStates.get(sshTargetId)?.status === 'connected'
  )
  const serverForwards = useRuntimeEnvironmentCapability(
    window.api?.runtimeEnvironments?.portForwards ? environmentId : null,
    NETWORK_PORT_FORWARD_RUNTIME_CAPABILITY
  )
  const canForwardRemoteWeb =
    !isLocalHost &&
    !isWebClient &&
    (sshTargetId !== null
      ? sshConnected && Boolean(window.api?.ssh?.ensurePortForward)
      : serverForwards)

  const forwardConnectionKey = environmentId ? (sshTargetId ?? environmentId) : null
  const forwards = useAppStore((s) =>
    forwardConnectionKey
      ? (s.portForwardsByConnection[forwardConnectionKey] ?? NO_FORWARDS)
      : NO_FORWARDS
  )
  const activeForward =
    !isLocalHost && webState?.url ? forwardedTargetForRemoteUrl(webState.url, forwards) : null

  const webEndpoint = webState?.port ? `http://127.0.0.1:${webState.port}` : null
  const canOpenTab = isLocalHost || canForwardRemoteWeb
  const canOpenExternal =
    canOpenExternalBrowser ||
    (canForwardRemoteWeb && typeof window.api?.shell?.openUrl === 'function')

  const handleOpenInMioTab = useCallback(async () => {
    const webUrl = webState?.url
    if (!webUrl) {
      return
    }
    if (isLocalHost) {
      if (await openBrowserProfileTab(webUrl, null)) {
        closeSettingsPage()
      } else {
        toast.error(
          t('settings.magpie.web.openTabFailed', 'Open a workspace to view Magpie Web UI in a tab.')
        )
      }
      return
    }
    if (!environmentId || !canForwardRemoteWeb) {
      return
    }
    await runRemoteTabOpen({
      webUrl,
      environmentId,
      activeWorktreeId,
      createBrowserTab,
      closeSettingsPage,
      onBusyChange: setTunnelBusy,
      openTabFailedMessage: t(
        'settings.magpie.web.openTabFailed',
        'Open a workspace to view Magpie Web UI in a tab.'
      ),
      tabTitle: t('settings.magpie.web.tabTitle', 'Magpie Web UI')
    })
  }, [
    activeWorktreeId,
    canForwardRemoteWeb,
    closeSettingsPage,
    createBrowserTab,
    environmentId,
    isLocalHost,
    openBrowserProfileTab,
    t,
    webState?.url
  ])

  const handleOpenExternal = useCallback(() => {
    const webUrl = webState?.url
    if (!webUrl || !canOpenExternal) {
      return
    }
    if (isLocalHost) {
      openAppHttpLink(webUrl, { destination: 'system' })
      return
    }
    if (environmentId) {
      void openServerLoopbackInSystemBrowser(webUrl, environmentId, null)
    }
  }, [canOpenExternal, environmentId, isLocalHost, webState?.url])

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
          <div className="flex flex-wrap items-center gap-2">
            <Badge variant={webState?.running ? 'default' : 'secondary'}>
              {webState?.running
                ? t('settings.magpie.web.running', 'Running')
                : t('settings.magpie.web.stopped', 'Stopped')}
            </Badge>
            {webEndpoint ? (
              <span className="font-mono text-muted-foreground">{webEndpoint}</span>
            ) : null}
            {activeForward ? (
              <Badge variant="outline">
                <span className="font-mono">
                  {t('settings.magpie.web.forwardedBadge', 'Forwarded 127.0.0.1:{{port}}', {
                    port: activeForward.forward.localPort
                  })}
                </span>
              </Badge>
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
                  disabled={!canOpenTab || tunnelBusy}
                  onClick={() => void handleOpenInMioTab()}
                >
                  {tunnelBusy
                    ? t('settings.magpie.web.forwarding', 'Forwarding...')
                    : t('settings.magpie.web.openInMio', 'Open in Mio Tab')}
                </Button>
                {canOpenExternal ? (
                  <Button
                    size="sm"
                    variant="ghost"
                    disabled={tunnelBusy}
                    onClick={handleOpenExternal}
                  >
                    {t('settings.magpie.web.openExternal', 'Open in Browser')}
                  </Button>
                ) : null}
              </>
            ) : null}
          </div>
        </div>
        {!isLocalHost && !canForwardRemoteWeb ? (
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
