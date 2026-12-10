import { useState } from 'react'
import { toast } from 'sonner'
import { Copy, RefreshCw } from 'lucide-react'
import { useTranslate } from '@/i18n/use-translate'
import { Button } from '../../ui/button'
import { SettingsGroup } from '../section-layout/SettingsGroup'

export const MAGPIE_LOGS_SECTION_ID = 'magpie-logs'

type MagpieLogsCardProps = {
  logs: string[] | null
  loading: boolean
  error: string | null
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
  onRefresh
}: MagpieLogsCardProps): React.JSX.Element {
  const t = useTranslate()
  const [open, setOpen] = useState(false)

  return (
    <SettingsGroup
      id={MAGPIE_LOGS_SECTION_ID}
      title={t('settings.magpie.logs.title', 'Diagnostic logs')}
      description={t(
        'settings.magpie.logs.description',
        'The Magpie app log with keys masked. Attach it when reporting gateway issues.'
      )}
      action={
        <div className="flex flex-wrap gap-1.5">
          <Button
            size="sm"
            variant="outline"
            disabled={loading}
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
        <button
          type="button"
          aria-expanded={open}
          className="flex w-full items-center gap-1.5 text-left font-medium text-muted-foreground hover:text-foreground"
          onClick={() => setOpen((value) => !value)}
        >
          {open
            ? t('settings.magpie.logs.hide', 'Hide recent log lines')
            : t('settings.magpie.logs.show', 'Show recent log lines')}
        </button>
        {open ? (
          <div className="mt-2">
            {error ? (
              <p role="alert" className="text-destructive">
                {error}
              </p>
            ) : !logs ? (
              <p className="text-muted-foreground">
                {loading
                  ? t('settings.magpie.logs.loading', 'Reading logs...')
                  : t('settings.magpie.logs.empty', 'No log lines.')}
              </p>
            ) : (
              <pre className="scrollbar-sleek max-h-64 overflow-y-auto overflow-x-hidden rounded-lg border border-border/60 bg-background/40 p-3 font-mono text-[11px] leading-relaxed whitespace-pre-wrap break-all">
                {logs.join('\n')}
              </pre>
            )}
          </div>
        ) : null}
      </div>
    </SettingsGroup>
  )
}
