import { useState } from 'react'
import { useTranslate } from '@/i18n/use-translate'
import type { MagpieSessionsResponse } from '../../../../../shared/magpie/magpie-types'
import { Button } from '../../ui/button'
import { SettingsGroup } from '../section-layout/SettingsGroup'
import {
  formatMagpieCompactTokens as formatCompactTokens,
  formatMagpieCost as formatCost,
  formatMagpieUsageNumber as formatNumber
} from './magpie-usage-format'

export const MAGPIE_SESSIONS_SECTION_ID = 'magpie-sessions'

const DAY_OPTIONS = [7, 30, 90] as const
const TOP_MODEL_LIMIT = 5

type MagpieSessionsCardProps = {
  sessions: MagpieSessionsResponse | null
  loading: boolean
  error: string | null
  onDaysChange: (days: number) => void
}

function SessionStat({ label, value, hint }: { label: string; value: string; hint?: string }) {
  return (
    <div className="rounded-lg border border-border/60 bg-background/40 px-3 py-2">
      <div className="text-[11px] text-muted-foreground">{label}</div>
      <div className="text-sm font-semibold tabular-nums">{value}</div>
      {hint ? <div className="text-[11px] text-muted-foreground">{hint}</div> : null}
    </div>
  )
}

export function MagpieSessionsCard({
  sessions,
  loading,
  error,
  onDaysChange
}: MagpieSessionsCardProps): React.JSX.Element {
  const t = useTranslate()
  const summary = sessions?.summary ?? null
  const topModels = summary ? summary.models.slice(0, TOP_MODEL_LIMIT) : []

  return (
    <SettingsGroup
      id={MAGPIE_SESSIONS_SECTION_ID}
      title={t('settings.magpie.sessions.title', 'Sessions spend')}
      description={t(
        'settings.magpie.sessions.description',
        'Local agent session spend recorded by Magpie, per day and per model.'
      )}
      wrapAction
      action={
        <div className="flex flex-wrap gap-1">
          {DAY_OPTIONS.map((option) => (
            <Button
              key={option}
              size="xs"
              variant={sessions?.days === option ? 'secondary' : 'ghost'}
              disabled={loading}
              onClick={() => onDaysChange(option)}
            >
              {t('settings.magpie.sessions.daysOption', '{{days}}d', { days: option })}
            </Button>
          ))}
        </div>
      }
    >
      <div className="py-3 text-xs">
        {error ? (
          <p role="alert" className="text-destructive">
            {error}
          </p>
        ) : loading && !sessions ? (
          <p className="text-muted-foreground">
            {t('settings.magpie.sessions.loading', 'Reading session spend...')}
          </p>
        ) : !summary ? (
          <p className="text-muted-foreground">
            {sessions?.message ??
              t(
                'settings.magpie.sessions.unavailable',
                'No session spend recorded. Enable it with `magpie sessions read on`.'
              )}
          </p>
        ) : (
          <>
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <SessionStat
                label={t('settings.magpie.sessions.cost', 'Estimated cost')}
                value={formatCost(summary.cost)}
                hint={
                  summary.unpriced.length > 0
                    ? t('settings.magpie.sessions.unpriced', '{{count}} unpriced models', {
                        count: summary.unpriced.length
                      })
                    : undefined
                }
              />
              <SessionStat
                label={t('settings.magpie.sessions.inputOutput', 'Input / Output')}
                value={`${formatCompactTokens(summary.input)} / ${formatCompactTokens(summary.output)}`}
              />
              <SessionStat
                label={t('settings.magpie.sessions.cacheRead', 'Cache read')}
                value={formatCompactTokens(summary.cacheRead)}
              />
              <SessionStat
                label={t('settings.magpie.sessions.activeTime', 'Active time')}
                value={t('settings.magpie.sessions.minutes', '{{minutes}} min', {
                  minutes: formatNumber(Math.round(summary.active / 60))
                })}
                hint={summary.from && summary.to ? `${summary.from} – ${summary.to}` : undefined}
              />
            </div>
            {summary.days.length > 0 ? (
              <div className="mt-3 overflow-x-auto">
                <table className="w-full text-right tabular-nums">
                  <thead>
                    <tr className="text-[11px] text-muted-foreground">
                      <th className="py-1 text-left font-medium">
                        {t('settings.magpie.sessions.day', 'Day')}
                      </th>
                      <th className="py-1 font-medium">
                        {t('settings.magpie.sessions.cost', 'Estimated cost')}
                      </th>
                      <th className="py-1 font-medium">
                        {t('settings.magpie.sessions.input', 'Input')}
                      </th>
                      <th className="py-1 font-medium">
                        {t('settings.magpie.sessions.output', 'Output')}
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {summary.days.map((day) => (
                      <tr key={day.date} className="border-t border-border/40">
                        <td className="py-1 text-left">{day.date}</td>
                        <td className="py-1">{formatCost(day.cost)}</td>
                        <td className="py-1">{formatCompactTokens(day.input)}</td>
                        <td className="py-1">{formatCompactTokens(day.output)}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : null}
            {topModels.length > 0 ? (
              <div className="mt-3 space-y-1">
                <div className="text-[11px] font-medium text-muted-foreground">
                  {t('settings.magpie.sessions.topModels', 'Top models')}
                </div>
                {topModels.map((model) => (
                  <div
                    key={model.name}
                    className="flex items-center justify-between gap-2 tabular-nums"
                  >
                    <span className="truncate">{model.name}</span>
                    <span className="text-muted-foreground">{formatCost(model.cost)}</span>
                  </div>
                ))}
              </div>
            ) : null}
          </>
        )}
      </div>
    </SettingsGroup>
  )
}

export function useMagpieSessionsDays(): [number, (days: number) => void] {
  const [days, setDays] = useState<number>(7)
  return [days, setDays]
}
