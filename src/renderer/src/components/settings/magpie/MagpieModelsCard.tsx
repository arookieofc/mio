import { useMemo, useState } from 'react'
import { useTranslate } from '@/i18n/use-translate'
import type { MagpieModelSummary } from '../../../../../shared/magpie/magpie-types'
import { Badge } from '../../ui/badge'
import { Button } from '../../ui/button'
import { Input } from '../../ui/input'
import { SettingsGroup } from '../section-layout/SettingsGroup'

function formatContextWindow(tokens: number | null): string | null {
  if (!tokens || tokens <= 0) {
    return null
  }
  if (tokens >= 1_000_000) {
    return `${(tokens / 1_000_000).toFixed(tokens % 1_000_000 === 0 ? 0 : 1)}M`
  }
  if (tokens >= 1_000) {
    return `${Math.round(tokens / 1_000)}k`
  }
  return String(tokens)
}

type MagpieModelsCardProps = {
  models: MagpieModelSummary[] | null
  loading: boolean
  error: string | null
  syncBusy: boolean
  onSync: () => void
}

export function MagpieModelsCard({
  models,
  loading,
  error,
  syncBusy,
  onSync
}: MagpieModelsCardProps): React.JSX.Element {
  const t = useTranslate()
  const [filter, setFilter] = useState('')

  const filteredModels = useMemo(() => {
    if (!models) {
      return []
    }
    const q = filter.trim().toLowerCase()
    if (!q) {
      return models
    }
    return models.filter((model) =>
      [model.id, model.displayName, model.ownedBy ?? '', model.magpieLabel ?? '']
        .join(' ')
        .toLowerCase()
        .includes(q)
    )
  }, [models, filter])

  return (
    <SettingsGroup
      title={t('settings.magpie.models.title', 'Models & routing groups')}
      description={t(
        'settings.magpie.models.description',
        'Available models and smart routing aliases advertised by your Magpie gateway.'
      )}
      action={
        <div className="flex items-center gap-2">
          {models ? (
            <Badge variant="secondary">
              {t('settings.magpie.models.count', '{{count}} models', { count: models.length })}
            </Badge>
          ) : null}
          <Button size="sm" variant="outline" disabled={syncBusy} onClick={onSync}>
            {syncBusy
              ? t('settings.magpie.models.syncing', 'Syncing...')
              : t('settings.magpie.models.sync', 'Sync catalog')}
          </Button>
        </div>
      }
    >
      <div className="space-y-3 py-3">
        <Input
          value={filter}
          onChange={(event) => setFilter(event.target.value)}
          placeholder={t(
            'settings.magpie.models.searchPlaceholder',
            'Filter models or providers...'
          )}
        />
        {error ? (
          <p role="alert" className="text-xs text-destructive">
            {error}
          </p>
        ) : loading && !models ? (
          <p className="text-xs text-muted-foreground">
            {t('settings.magpie.models.loading', 'Loading model catalog...')}
          </p>
        ) : filteredModels.length === 0 ? (
          <p className="text-xs text-muted-foreground">
            {t('settings.magpie.models.empty', 'No matching models found.')}
          </p>
        ) : (
          <div className="max-h-80 divide-y divide-border/50 overflow-y-auto scrollbar-sleek pr-1">
            {filteredModels.map((model) => {
              const contextLabel = formatContextWindow(model.contextWindow)
              return (
                <div
                  key={model.id}
                  className="flex flex-wrap items-center justify-between gap-2 py-2"
                >
                  <div className="min-w-0">
                    <div className="truncate text-xs font-medium">{model.displayName}</div>
                    <div className="truncate font-mono text-[11px] text-muted-foreground">
                      {model.id}
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {model.magpieLabel ? (
                      <Badge variant="default">{model.magpieLabel}</Badge>
                    ) : null}
                    {model.ownedBy ? <Badge variant="outline">{model.ownedBy}</Badge> : null}
                    {model.reasoning ? (
                      <Badge variant="secondary">
                        {t('settings.magpie.models.reasoning', 'Reasoning')}
                      </Badge>
                    ) : null}
                    {model.toolCall ? (
                      <Badge variant="secondary">
                        {t('settings.magpie.models.tools', 'Tools')}
                      </Badge>
                    ) : null}
                    {contextLabel ? (
                      <span className="font-mono text-[11px] text-muted-foreground">
                        {contextLabel}
                      </span>
                    ) : null}
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </div>
    </SettingsGroup>
  )
}
