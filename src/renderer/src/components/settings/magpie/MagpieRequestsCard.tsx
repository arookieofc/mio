import { RefreshCw } from 'lucide-react'
import { useTranslate } from '@/i18n/use-translate'
import {
  MAGPIE_REQUEST_WINDOWS,
  type MagpieRequestEntry,
  type MagpieRequestWindow
} from '../../../../../shared/magpie/magpie-types'
import { Badge } from '../../ui/badge'
import { Button } from '../../ui/button'
import { SettingsGroup } from '../section-layout/SettingsGroup'
import {
  formatMagpieCompactTokens as formatCompactTokens,
  formatMagpieCost as formatCost,
  formatMagpieTimestamp as formatTimestamp
} from './magpie-usage-format'

export const MAGPIE_REQUESTS_SECTION_ID = 'magpie-requests'

type MagpieRequestsCardProps = {
  window: MagpieRequestWindow
  requests: MagpieRequestEntry[] | null
  loading: boolean
  error: string | null
  onWindowChange: (window: MagpieRequestWindow) => void
  onRefresh: () => void
}

function formatDuration(durationMs: number | null): string | null {
  if (durationMs === null) {
    return null
  }
  if (durationMs >= 1000) {
    return `${(durationMs / 1000).toFixed(1)}s`
  }
  return `${Math.round(durationMs)}ms`
}

function buildRequestRows(
  requests: MagpieRequestEntry[]
): { entry: MagpieRequestEntry; key: string }[] {
  const counts = new Map<string, number>()
  return requests.map((entry) => {
    const base = `${entry.time}:${entry.agent ?? ''}:${entry.servedModel ?? entry.model ?? ''}:${entry.inputTokens}:${entry.outputTokens}`
    const occurrence = (counts.get(base) ?? 0) + 1
    counts.set(base, occurrence)
    return { entry, key: occurrence === 1 ? base : `${base}#${occurrence}` }
  })
}

export function MagpieRequestsCard({
  window,
  requests,
  loading,
  error,
  onWindowChange,
  onRefresh
}: MagpieRequestsCardProps): React.JSX.Element {
  const t = useTranslate()

  return (
    <SettingsGroup
      id={MAGPIE_REQUESTS_SECTION_ID}
      title={t('settings.magpie.requests.title', 'Recent requests')}
      description={t(
        'settings.magpie.requests.description',
        'Recent gateway calls with routed model, latency, tokens, cost, and error status.'
      )}
      wrapAction
      action={
        <div className="flex flex-wrap items-center gap-1.5">
          <div className="flex flex-wrap gap-1">
            {MAGPIE_REQUEST_WINDOWS.map((option) => (
              <Button
                key={option}
                size="xs"
                variant={window === option ? 'secondary' : 'ghost'}
                disabled={loading}
                onClick={() => onWindowChange(option)}
              >
                {option}
              </Button>
            ))}
          </div>
          <Button size="sm" variant="outline" disabled={loading} onClick={onRefresh}>
            <RefreshCw className="size-3.5" />
            {t('settings.magpie.actions.refresh', 'Refresh')}
          </Button>
        </div>
      }
    >
      <div className="py-3 text-xs">
        {error ? (
          <p role="alert" className="text-destructive">
            {error}
          </p>
        ) : loading && !requests ? (
          <p className="text-muted-foreground">
            {t('settings.magpie.requests.loading', 'Loading recent requests...')}
          </p>
        ) : !requests || requests.length === 0 ? (
          <p className="text-muted-foreground">
            {t('settings.magpie.requests.empty', 'No requests recorded in this window.')}
          </p>
        ) : (
          <div className="scrollbar-sleek max-h-96 divide-y divide-border/50 overflow-y-auto pr-1">
            {buildRequestRows(requests).map(({ entry, key }) => {
              const modelLabel =
                entry.requestedModel &&
                entry.servedModel &&
                entry.requestedModel !== entry.servedModel
                  ? `${entry.requestedModel} -> ${entry.servedModel}`
                  : (entry.servedModel ?? entry.model ?? entry.requestedModel ?? '—')
              const duration = formatDuration(entry.durationMs)
              const timeLabel = formatTimestamp(entry.time) ?? entry.time
              return (
                <div key={key} className="space-y-1 py-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex min-w-0 flex-wrap items-center gap-1.5">
                      {entry.agent ? <Badge variant="secondary">{entry.agent}</Badge> : null}
                      <span className="truncate font-mono text-xs">{modelLabel}</span>
                      {entry.effort ? <Badge variant="outline">{entry.effort}</Badge> : null}
                      {entry.error ? (
                        <Badge variant="destructive">
                          {entry.status !== null
                            ? String(entry.status)
                            : t('settings.magpie.requests.errorBadge', 'ERR')}
                        </Badge>
                      ) : entry.status !== null ? (
                        <Badge variant="outline">{entry.status}</Badge>
                      ) : null}
                    </div>
                    <div className="flex flex-wrap items-center gap-2 text-2xs tabular-nums text-muted-foreground">
                      {entry.inputTokens > 0 || entry.outputTokens > 0 ? (
                        <span>
                          {formatCompactTokens(entry.inputTokens)} /{' '}
                          {formatCompactTokens(entry.outputTokens)}
                        </span>
                      ) : null}
                      {entry.costUsd !== null ? (
                        <span className="text-foreground">{formatCost(entry.costUsd)}</span>
                      ) : null}
                      {duration ? <span>{duration}</span> : null}
                      <span>{timeLabel}</span>
                    </div>
                  </div>
                  {entry.provider || entry.account ? (
                    <div className="flex flex-wrap gap-2 text-2xs text-muted-foreground">
                      {entry.provider ? <span>{entry.provider}</span> : null}
                      {entry.account ? <span className="truncate">{entry.account}</span> : null}
                    </div>
                  ) : null}
                  {entry.errorMessage ? (
                    <p className="break-words text-2xs text-destructive">{entry.errorMessage}</p>
                  ) : null}
                </div>
              )
            })}
          </div>
        )}
      </div>
    </SettingsGroup>
  )
}
