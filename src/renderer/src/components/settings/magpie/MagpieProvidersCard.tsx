import { useState } from 'react'
import { useTranslate } from '@/i18n/use-translate'
import type {
  MagpieAddProviderInput,
  MagpieProviderPreset,
  MagpieProviderSummary,
  MagpieProviderTestResponse
} from '../../../../../shared/magpie/magpie-types'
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
import { Switch } from '../../ui/switch'
import { SettingsGroup } from '../section-layout/SettingsGroup'
import { MagpieProviderAddDialog } from './MagpieProviderAddDialog'
import { MagpieProviderKeyDialog } from './MagpieProviderKeyDialog'

export const MAGPIE_PROVIDERS_SECTION_ID = 'magpie-providers'

type MagpieProvidersCardProps = {
  providers: MagpieProviderSummary[] | null
  loading: boolean
  error: string | null
  presets: MagpieProviderPreset[] | null
  presetsLoading: boolean
  busyKey: string | null
  testResultsById: Record<string, MagpieProviderTestResponse>
  onLoadPresets: () => void
  onAddProvider: (input: MagpieAddProviderInput) => Promise<boolean>
  onToggleEnabled: (id: string, enabled: boolean) => void
  onUpdateKey: (id: string, apiKey: string) => Promise<boolean>
  onTestProvider: (id: string) => void
  onDeleteProvider: (id: string) => Promise<boolean>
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
  error,
  presets,
  presetsLoading,
  busyKey,
  testResultsById,
  onLoadPresets,
  onAddProvider,
  onToggleEnabled,
  onUpdateKey,
  onTestProvider,
  onDeleteProvider
}: MagpieProvidersCardProps): React.JSX.Element {
  const t = useTranslate()
  const [addOpen, setAddOpen] = useState(false)
  const [keyTarget, setKeyTarget] = useState<MagpieProviderSummary | null>(null)
  const [deleteTarget, setDeleteTarget] = useState<MagpieProviderSummary | null>(null)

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
      wrapAction
      action={
        <div className="flex flex-wrap items-center gap-2">
          {providers ? (
            <Badge variant="secondary">
              {t('settings.magpie.providers.enabledCount', '{{enabled}} of {{total}} on', {
                enabled: enabledCount,
                total: providers.length
              })}
            </Badge>
          ) : null}
          <Button
            size="sm"
            variant="default"
            disabled={busyKey !== null}
            onClick={() => setAddOpen(true)}
          >
            {t('settings.magpie.providers.addButton', 'Add provider')}
          </Button>
        </div>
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
            {sorted.map((provider) => {
              const testResult = testResultsById[provider.id]
              const testing = busyKey === `test:${provider.id}`
              return (
                <div key={provider.id} className="space-y-1.5 py-2">
                  <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1.5">
                    <div className="flex min-w-0 flex-wrap items-center gap-1.5">
                      <Switch
                        size="compact"
                        checked={provider.enabled}
                        disabled={busyKey !== null}
                        onCheckedChange={(checked) => onToggleEnabled(provider.id, checked)}
                        aria-label={t('settings.magpie.providers.toggleLabel', 'Enable {{name}}', {
                          name: provider.name
                        })}
                      />
                      <span className="truncate font-medium">{provider.name}</span>
                      <span className="font-mono text-2xs text-muted-foreground">
                        {provider.id}
                      </span>
                      {provider.custom ? (
                        <Badge variant="outline">
                          {t('settings.magpie.providers.custom', 'custom')}
                        </Badge>
                      ) : null}
                      {provider.host ? (
                        <span className="truncate text-muted-foreground">{provider.host}</span>
                      ) : null}
                    </div>
                    <div className="flex flex-wrap items-center gap-1.5 text-muted-foreground">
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
                      <Button
                        size="xs"
                        variant="ghost"
                        disabled={busyKey !== null}
                        onClick={() => onTestProvider(provider.id)}
                      >
                        {testing
                          ? t('settings.magpie.providers.testing', 'Testing...')
                          : t('settings.magpie.providers.test', 'Test')}
                      </Button>
                      <Button
                        size="xs"
                        variant="ghost"
                        disabled={busyKey !== null}
                        onClick={() => setKeyTarget(provider)}
                      >
                        {t('settings.magpie.providers.keyButton', 'Key')}
                      </Button>
                      <Button
                        size="xs"
                        variant="ghost"
                        disabled={busyKey !== null}
                        onClick={() => setDeleteTarget(provider)}
                      >
                        {t('settings.magpie.providers.remove', 'Remove')}
                      </Button>
                    </div>
                  </div>
                  {testResult ? (
                    <p
                      className={
                        testResult.ok
                          ? 'font-mono text-2xs text-muted-foreground'
                          : 'font-mono text-2xs text-destructive'
                      }
                    >
                      {testResult.output}
                    </p>
                  ) : null}
                </div>
              )
            })}
          </div>
        )}
      </div>

      <MagpieProviderAddDialog
        open={addOpen}
        onOpenChange={setAddOpen}
        presets={presets}
        presetsLoading={presetsLoading}
        busy={busyKey === 'add'}
        onLoadPresets={onLoadPresets}
        onSubmit={onAddProvider}
      />

      <MagpieProviderKeyDialog
        provider={keyTarget}
        busy={keyTarget !== null && busyKey === `key:${keyTarget.id}`}
        onClose={() => setKeyTarget(null)}
        onSubmit={onUpdateKey}
      />

      <Dialog
        open={deleteTarget !== null}
        onOpenChange={(open) => {
          if (!open) {
            setDeleteTarget(null)
          }
        }}
      >
        <DialogContent
          size="confirm"
          initialFocus="cancel"
          busy={deleteTarget !== null && busyKey === `delete:${deleteTarget.id}`}
          showCloseButton={false}
        >
          <DialogHeader>
            <DialogTitle>
              {t('settings.magpie.providers.deleteTitle', 'Remove provider?')}
            </DialogTitle>
            <DialogDescription>
              {deleteTarget
                ? t(
                    'settings.magpie.providers.deleteDescription',
                    'Remove {{name}} ({{id}}) and its saved configuration from Magpie.',
                    { name: deleteTarget.name, id: deleteTarget.id }
                  )
                : ''}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              disabled={busyKey !== null}
              onClick={() => setDeleteTarget(null)}
            >
              {t('components.ui.dialog.cancel', 'Cancel')}
            </Button>
            <Button
              type="button"
              variant="destructive"
              size="sm"
              disabled={!deleteTarget || busyKey !== null}
              onClick={() => {
                if (!deleteTarget) {
                  return
                }
                void onDeleteProvider(deleteTarget.id).then((ok) => {
                  if (ok) {
                    setDeleteTarget(null)
                  }
                })
              }}
            >
              {t('settings.magpie.providers.confirmRemove', 'Remove')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </SettingsGroup>
  )
}
