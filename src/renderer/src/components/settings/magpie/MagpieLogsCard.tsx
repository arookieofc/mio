import { toast } from 'sonner'
import { ChevronDown, ChevronRight, Copy, RefreshCw } from 'lucide-react'
import { useTranslate } from '@/i18n/use-translate'
import { Badge } from '../../ui/badge'
import { Button } from '../../ui/button'
import { Switch } from '../../ui/switch'
import { SettingsGroup } from '../section-layout/SettingsGroup'

export const MAGPIE_LOGS_SECTION_ID = 'magpie-logs'

type MagpieLogsCardProps = {
  logs: string[] | null
  loading: boolean
  error: string | null
  open: boolean
  liveTail: boolean
  streamConnected: boolean
  onOpenChange: (open: boolean) => void
  onLiveTailChange: (live: boolean) => void
  onRefresh: () => void
}

async function copyLogs(logs: string[], copiedMessage: string): Promise<void> {
  try {
    await window.api.ui.writeClipboardText(logs.join('\n'))
    toast.success(copiedMessage)
  } catch (cause) {
    toast.error(cause instanceof Error ? cause.message : String(cause))
  }
}

export function MagpieLogsCard({
  logs,
  loading,
  error,
  open,
  liveTail,
  streamConnected,
  onOpenChange,
  onLiveTailChange,
  onRefresh
}: MagpieLogsCardProps): React.JSX.Element {
  const t = useTranslate()

  return (
    <SettingsGroup
      id={MAGPIE_LOGS_SECTION_ID}
      title={t('settings.magpie.logs.title', 'Diagnostic logs')}
      description={t(
        'settings.magpie.logs.description',
        'The Magpie app log with keys masked. Attach it when reporting gateway issues.'
      )}
      wrapAction
      action={
        <div className="flex flex-wrap items-center gap-2">
          <label className="flex items-center gap-1.5 text-xs text-muted-foreground">
            <Switch
              size="compact"
              checked={liveTail}
              onCheckedChange={(checked) => {
                if (checked && !open) {
                  onOpenChange(true)
                }
                onLiveTailChange(checked)
              }}
              aria-label={t('settings.magpie.logs.liveTail', 'Live tail')}
            />
            {t('settings.magpie.logs.liveTail', 'Live tail')}
          </label>
          <Button
            size="sm"
            variant="outline"
            disabled={loading || !logs || logs.length === 0}
            onClick={() => {
              if (logs && logs.length > 0) {
                void copyLogs(logs, t('settings.magpie.logs.copied', 'Logs copied.'))
              }
            }}
          >
            <Copy className="size-3.5" />
            {t('settings.magpie.logs.copy', 'Copy')}
          </Button>
          <Button size="sm" variant="outline" disabled={loading} onClick={onRefresh}>
            <RefreshCw className="size-3.5" />
            {loading
              ? t('settings.magpie.logs.refreshing', 'Refreshing...')
              : t('settings.magpie.logs.refresh', 'Refresh')}
          </Button>
        </div>
      }
    >
      <div className="py-3 text-xs">
        <div className="flex items-center justify-between gap-2">
          <button
            type="button"
            aria-expanded={open}
            className="flex items-center gap-1.5 text-left font-medium text-muted-foreground hover:text-foreground"
            onClick={() => onOpenChange(!open)}
          >
            {open ? <ChevronDown className="size-3.5" /> : <ChevronRight className="size-3.5" />}
            {open
              ? t('settings.magpie.logs.hide', 'Hide recent log lines')
              : t('settings.magpie.logs.show', 'Show recent log lines')}
          </button>
          {open && liveTail ? (
            <Badge variant={streamConnected ? 'default' : 'secondary'}>
              {streamConnected
                ? t('settings.magpie.logs.streaming', 'Live')
                : t('settings.magpie.logs.connecting', 'Connecting...')}
            </Badge>
          ) : null}
        </div>
        {open ? (
          <div className="mt-2">
            {error ? (
              <p role="alert" className="text-destructive">
                {error}
              </p>
            ) : !logs || (logs.length === 0 && !loading) ? (
              <p className="text-muted-foreground">
                {t('settings.magpie.logs.empty', 'No log lines.')}
              </p>
            ) : loading && logs.length === 0 ? (
              <p className="text-muted-foreground">
                {t('settings.magpie.logs.loading', 'Reading logs...')}
              </p>
            ) : (
              <pre className="scrollbar-sleek max-h-64 overflow-y-auto overflow-x-hidden rounded-lg border border-border/60 bg-background/40 p-3 font-mono text-2xs leading-relaxed whitespace-pre-wrap break-all">
                {logs.join('\n')}
              </pre>
            )}
          </div>
        ) : null}
      </div>
    </SettingsGroup>
  )
}
