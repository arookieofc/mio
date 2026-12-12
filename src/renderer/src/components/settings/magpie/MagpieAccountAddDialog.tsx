import { useEffect, useState } from 'react'
import { toast } from 'sonner'
import { Copy, ExternalLink } from 'lucide-react'
import { useTranslate } from '@/i18n/use-translate'
import { openAppHttpLink } from '@/lib/browser/navigation/app-http-link-open'
import { subscribeRuntimeRpc } from '@/runtime/rpc/subscriptions/runtime-rpc-subscribe'
import { parseAccountLoginEvent } from './magpie-account-login-events'
import type { MagpieSubscriptionAccount } from '../../../../../shared/magpie/magpie-types'
import type { RuntimeClientTarget } from '../../../../../shared/remote-runtime/host-catalog/runtime-client-target'
import { Badge } from '../../ui/badge'
import { Button } from '../../ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from '../../ui/dialog'
import { Input } from '../../ui/input'
import { Label } from '../../ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../../ui/select'

const LOGIN_AGENT_IDS = [
  'claude',
  'codex',
  'copilot',
  'gemini',
  'antigravity',
  'zed',
  'factory',
  'mimo',
  'custom'
] as const

type LoginAgentId = (typeof LOGIN_AGENT_IDS)[number]

type MagpieAccountAddDialogProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  target: RuntimeClientTarget
  onAccountsUpdated: (accounts: MagpieSubscriptionAccount[]) => void
}

type LoginAttempt = {
  agent: string
  host?: string
  seq: number
}

async function copyText(value: string, message: string): Promise<void> {
  try {
    await window.api.ui.writeClipboardText(value)
    toast.success(message)
  } catch (cause) {
    toast.error(cause instanceof Error ? cause.message : String(cause))
  }
}

export function MagpieAccountAddDialog({
  open,
  onOpenChange,
  target,
  onAccountsUpdated
}: MagpieAccountAddDialogProps): React.JSX.Element {
  const t = useTranslate()
  const agentLabels: Record<LoginAgentId, string> = {
    claude: t('settings.magpie.accounts.agentOption.claude', 'Claude Code'),
    codex: t('settings.magpie.accounts.agentOption.codex', 'ChatGPT / Codex'),
    copilot: t('settings.magpie.accounts.agentOption.copilot', 'GitHub Copilot'),
    gemini: t('settings.magpie.accounts.agentOption.gemini', 'Gemini CLI'),
    antigravity: t('settings.magpie.accounts.agentOption.antigravity', 'Antigravity'),
    zed: t('settings.magpie.accounts.agentOption.zed', 'Zed'),
    factory: t('settings.magpie.accounts.agentOption.factory', 'Factory'),
    mimo: t('settings.magpie.accounts.agentOption.mimo', 'Xiaomi MiMo'),
    custom: t('settings.magpie.accounts.customPluginOption', 'Plugin / Other')
  }
  const [selectedAgent, setSelectedAgent] = useState<string>('claude')
  const [customPlugin, setCustomPlugin] = useState('')
  const [copilotHost, setCopilotHost] = useState('')
  const [attempt, setAttempt] = useState<LoginAttempt | null>(null)
  const [lines, setLines] = useState<string[]>([])
  const [authUrl, setAuthUrl] = useState<string | null>(null)
  const [deviceCode, setDeviceCode] = useState<string | null>(null)
  const [statusError, setStatusError] = useState<string | null>(null)

  const environmentId = target.kind === 'environment' ? target.environmentId : null
  const effectiveAgent = selectedAgent === 'custom' ? customPlugin.trim() : selectedAgent
  const running = attempt !== null

  useEffect(() => {
    if (!open || !attempt) {
      return
    }
    let cancelled = false
    let unsubscribe: (() => void) | null = null
    const requestTarget: RuntimeClientTarget = environmentId
      ? { kind: 'environment', environmentId }
      : { kind: 'local' }

    void subscribeRuntimeRpc(
      requestTarget,
      'magpie.accountAddStream',
      {
        agent: attempt.agent,
        ...(attempt.host ? { host: attempt.host } : {})
      },
      {
        onEvent: (raw) => {
          if (cancelled) {
            return
          }
          const event = parseAccountLoginEvent(raw)
          if (!event) {
            return
          }
          if (event.type === 'output') {
            setLines((prev) => [...prev, event.line].slice(-200))
            if (event.authUrl) {
              setAuthUrl(event.authUrl)
            }
            if (event.deviceCode) {
              setDeviceCode(event.deviceCode)
            }
          } else if (event.type === 'done') {
            setAttempt(null)
            if (event.ok) {
              if (event.accounts) {
                onAccountsUpdated(event.accounts)
              }
              toast.success(t('settings.magpie.accounts.addedToast', 'Account signed in.'))
              onOpenChange(false)
            } else {
              setStatusError(event.message)
            }
          }
        },
        onError: (cause) => {
          if (!cancelled) {
            setAttempt(null)
            setStatusError(cause instanceof Error ? cause.message : String(cause))
          }
        },
        onClose: () => {
          if (!cancelled) {
            setAttempt(null)
          }
        }
      }
    )
      .then((sub) => {
        if (cancelled) {
          sub.unsubscribe()
        } else {
          unsubscribe = sub.unsubscribe
        }
      })
      .catch((cause: unknown) => {
        if (!cancelled) {
          setAttempt(null)
          setStatusError(cause instanceof Error ? cause.message : String(cause))
        }
      })

    return () => {
      cancelled = true
      unsubscribe?.()
    }
  }, [attempt, environmentId, onAccountsUpdated, onOpenChange, open, t])

  const handleOpenChange = (nextOpen: boolean): void => {
    if (!nextOpen) {
      setAttempt(null)
      setLines([])
      setAuthUrl(null)
      setDeviceCode(null)
      setStatusError(null)
    }
    onOpenChange(nextOpen)
  }

  const startSignIn = (): void => {
    if (!effectiveAgent) {
      setStatusError(
        t('settings.magpie.accounts.agentRequired', 'Choose an agent or enter a plugin id.')
      )
      return
    }
    setLines([])
    setAuthUrl(null)
    setDeviceCode(null)
    setStatusError(null)
    setAttempt((prev) => ({
      agent: effectiveAgent,
      ...(selectedAgent === 'copilot' && copilotHost.trim() ? { host: copilotHost.trim() } : {}),
      seq: (prev?.seq ?? 0) + 1
    }))
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent size="form" scrollable showCloseButton={false}>
        <DialogHeader>
          <DialogTitle>
            {t('settings.magpie.accounts.addTitle', 'Add subscription account')}
          </DialogTitle>
          <DialogDescription>
            {t(
              'settings.magpie.accounts.addDescription',
              'Start a Magpie sign-in flow and finish authorization in your browser.'
            )}
          </DialogDescription>
        </DialogHeader>
        <div className="space-y-3 text-xs">
          <div className="space-y-1.5">
            <Label>{t('settings.magpie.accounts.agentLabel', 'Provider / Agent')}</Label>
            <Select
              disabled={running}
              value={selectedAgent}
              onValueChange={(value) => {
                setSelectedAgent(value)
                setStatusError(null)
              }}
            >
              <SelectTrigger size="sm" className="w-full">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                {LOGIN_AGENT_IDS.map((agentId) => (
                  <SelectItem key={agentId} value={agentId}>
                    {agentLabels[agentId]}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>

          {selectedAgent === 'custom' ? (
            <div className="space-y-1.5">
              <Label htmlFor="magpie-account-plugin">
                {t('settings.magpie.accounts.pluginLabel', 'Plugin id')}
              </Label>
              <Input
                id="magpie-account-plugin"
                density="compact"
                disabled={running}
                value={customPlugin}
                onChange={(e) => setCustomPlugin(e.target.value)}
                placeholder={t(
                  'settings.magpie.accounts.pluginPlaceholder',
                  'opencode-plugin-name'
                )}
              />
            </div>
          ) : null}

          {selectedAgent === 'copilot' ? (
            <div className="space-y-1.5">
              <Label htmlFor="magpie-copilot-host">
                {t(
                  'settings.magpie.accounts.copilotHostLabel',
                  'GitHub Enterprise host (optional)'
                )}
              </Label>
              <Input
                id="magpie-copilot-host"
                density="compact"
                disabled={running}
                value={copilotHost}
                onChange={(e) => setCopilotHost(e.target.value)}
                placeholder={t(
                  'settings.magpie.accounts.copilotHostPlaceholder',
                  'company.ghe.com'
                )}
              />
            </div>
          ) : null}

          {authUrl || deviceCode ? (
            <div className="space-y-2 rounded-lg border border-border/60 bg-background/40 p-3">
              {deviceCode ? (
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span className="text-muted-foreground">
                      {t('settings.magpie.accounts.deviceCode', 'Device code:')}
                    </span>
                    <Badge variant="secondary">
                      <code className="font-mono">{deviceCode}</code>
                    </Badge>
                  </div>
                  <Button
                    type="button"
                    size="xs"
                    variant="outline"
                    onClick={() =>
                      void copyText(
                        deviceCode,
                        t('settings.magpie.accounts.codeCopied', 'Device code copied.')
                      )
                    }
                  >
                    <Copy className="size-3" />
                    {t('settings.magpie.accounts.copyCode', 'Copy code')}
                  </Button>
                </div>
              ) : null}
              {authUrl ? (
                <div className="flex flex-wrap items-center gap-2">
                  <Button
                    type="button"
                    size="sm"
                    variant="default"
                    onClick={() => openAppHttpLink(authUrl, { destination: 'system' })}
                  >
                    <ExternalLink className="size-3.5" />
                    {t('settings.magpie.accounts.openSignInLink', 'Open sign-in link')}
                  </Button>
                  <Button
                    type="button"
                    size="sm"
                    variant="outline"
                    onClick={() =>
                      void copyText(
                        authUrl,
                        t('settings.magpie.accounts.linkCopied', 'Sign-in link copied.')
                      )
                    }
                  >
                    <Copy className="size-3.5" />
                    {t('settings.magpie.accounts.copySignInLink', 'Copy link')}
                  </Button>
                </div>
              ) : null}
            </div>
          ) : null}

          {lines.length > 0 ? (
            <pre className="scrollbar-sleek max-h-48 overflow-y-auto overflow-x-hidden rounded-lg border border-border/60 bg-background/40 p-2.5 font-mono text-2xs leading-relaxed whitespace-pre-wrap break-all">
              {lines.join('\n')}
            </pre>
          ) : null}

          {statusError ? (
            <p role="alert" className="text-destructive">
              {statusError}
            </p>
          ) : null}

          <DialogFooter>
            <Button type="button" variant="ghost" size="sm" onClick={() => handleOpenChange(false)}>
              {t('components.ui.dialog.cancel', 'Cancel')}
            </Button>
            <Button
              type="button"
              size="sm"
              disabled={running || !effectiveAgent}
              onClick={startSignIn}
            >
              {running
                ? t('settings.magpie.accounts.signingIn', 'Waiting for sign-in...')
                : t('settings.magpie.accounts.startSignIn', 'Start sign-in')}
            </Button>
          </DialogFooter>
        </div>
      </DialogContent>
    </Dialog>
  )
}
