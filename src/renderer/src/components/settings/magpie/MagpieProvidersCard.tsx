import { useTranslate } from '@/i18n/use-translate'
import type { MagpieProviderSummary } from '../../../../../shared/magpie/magpie-types'
import { Badge } from '../../ui/badge'
import { SettingsGroup } from '../section-layout/SettingsGroup'

export const MAGPIE_PROVIDERS_SECTION_ID = 'magpie-providers'

type MagpieProvidersCardProps = {
  providers: MagpieProviderSummary[] | null
  loading: boolean
  error: string | null
}

function modelSummary(provider: MagpieProviderSummary): string {
  if (provider.totalModels === null) {
    return ''
  }
  if (provider.activeModels !== null) {
    return `${provider.activeModels} / ${provider.totalModels}`
  }
  return `${provider.totalModels}`
}

export function MagpieProvidersCard({
  providers,
  loading,
  error
}: MagpieProvidersCardProps): React.JSX.Element {
  const t = useTranslate()
  const sorted = providers
    ? [...providers].sort((a, b) => Number(b.enabled) - Number(a.enabled))
    : null
  const enabledCount = providers?.filter((provider) => provider.enabled).length ?? 0

  return (
    <SettingsGroup
      id={MAGPIE_PROVIDERS_SECTION_ID}
      title={t('settings.magpie.providers.title', 'Providers overview')}
      description={t(
        'settings.magpie.providers.description',
        'Every provider Magpie knows, its sign-in and how many models it serves. Keys are never shown.'
      )}
      action={
        providers ? (
          <Badge variant="secondary">
            {t('settings.magpie.providers.enabledCount', '{{enabled}} of {{total}} on', {
              enabled: enabledCount,
              total: providers.length
            })}
          </Badge>
        ) : undefined
      }
    >
      <div className="py-3 text-xs">
        {error ? (
          <p role="alert" className="text-destructive">
            {error}
          </p>
        ) : loading && !providers ? (
          <p className="text-muted-foreground">
            {t('settings.magpie.providers.loading', 'Reading providers...')}
          </p>
        ) : !sorted || sorted.length === 0 ? (
          <p className="text-muted-foreground">
            {t('settings.magpie.providers.empty', 'No providers reported by the Magpie CLI.')}
          </p>
        ) : (
          <div className="divide-y divide-border/50">
            {sorted.map((provider) => (
              <div
                key={provider.id}
                className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 py-2"
              >
                <div className="flex min-w-0 flex-wrap items-center gap-1.5">
                  <span className="truncate font-medium">{provider.name}</span>
                  {provider.custom ? (
                    <Badge variant="outline">
                      {t('settings.magpie.providers.custom', 'custom')}
                    </Badge>
                  ) : null}
                  {provider.host ? (
                    <span className="truncate text-muted-foreground">{provider.host}</span>
                  ) : null}
                </div>
                <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-muted-foreground">
                  {provider.enabled ? (
                    <span className="text-foreground">
                      {provider.signedInAs ?? t('settings.magpie.providers.on', 'on')}
                    </span>
                  ) : (
                    <span>{t('settings.magpie.providers.off', 'switched off')}</span>
                  )}
                  {provider.totalModels !== null ? (
                    <span className="tabular-nums">
                      {t('settings.magpie.providers.models', '{{summary}} models', {
                        summary: modelSummary(provider)
                      })}
                    </span>
                  ) : null}
                  {provider.activeAgents.length > 0 ? (
                    <span>
                      {t('settings.magpie.providers.usedBy', 'used by {{agents}}', {
                        agents: provider.activeAgents.join(', ')
                      })}
                    </span>
                  ) : null}
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </SettingsGroup>
  )
}
