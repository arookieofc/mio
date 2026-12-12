import { useEffect, useMemo, useState } from 'react'
import { useTranslate } from '@/i18n/use-translate'
import type {
  MagpieAddProviderInput,
  MagpieProviderEndpointKind,
  MagpieProviderPreset
} from '../../../../../shared/magpie/magpie-types'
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

type MagpieProviderAddDialogProps = {
  open: boolean
  onOpenChange: (open: boolean) => void
  presets: MagpieProviderPreset[] | null
  presetsLoading: boolean
  busy: boolean
  onLoadPresets: () => void
  onSubmit: (input: MagpieAddProviderInput) => Promise<boolean>
}

function toEndpointKind(value: string): MagpieProviderEndpointKind {
  if (value === 'anthropic' || value === 'responses' || value === 'gemini') {
    return value
  }
  return 'url'
}

export function MagpieProviderAddDialog({
  open,
  onOpenChange,
  presets,
  presetsLoading,
  busy,
  onLoadPresets,
  onSubmit
}: MagpieProviderAddDialogProps): React.JSX.Element {
  const t = useTranslate()
  const [mode, setMode] = useState<'preset' | 'custom'>('preset')
  const [presetSearch, setPresetSearch] = useState('')
  const [selectedPresetId, setSelectedPresetId] = useState('')
  const [presetApiKey, setPresetApiKey] = useState('')
  const [presetCustomId, setPresetCustomId] = useState('')

  const [customName, setCustomName] = useState('')
  const [customId, setCustomId] = useState('')
  const [endpointKind, setEndpointKind] = useState<MagpieProviderEndpointKind>('url')
  const [customUrl, setCustomUrl] = useState('')
  const [customApiKey, setCustomApiKey] = useState('')
  const [customModels, setCustomModels] = useState('')
  const [validationError, setValidationError] = useState<string | null>(null)

  useEffect(() => {
    if (open && presets === null && !presetsLoading) {
      onLoadPresets()
    }
  }, [onLoadPresets, open, presets, presetsLoading])

  const filteredPresets = useMemo(() => {
    if (!presets) {
      return []
    }
    const needle = presetSearch.trim().toLowerCase()
    if (!needle) {
      return presets
    }
    return presets.filter(
      (item) =>
        item.name.toLowerCase().includes(needle) ||
        item.id.toLowerCase().includes(needle) ||
        item.section.toLowerCase().includes(needle)
    )
  }, [presetSearch, presets])

  const selectedPreset = useMemo(
    () => presets?.find((item) => item.id === selectedPresetId) ?? null,
    [presets, selectedPresetId]
  )

  const handleOpenChange = (nextOpen: boolean): void => {
    if (!nextOpen) {
      setValidationError(null)
    }
    onOpenChange(nextOpen)
  }

  const handleSubmit = (event: React.FormEvent): void => {
    event.preventDefault()
    setValidationError(null)
    if (mode === 'preset') {
      if (!selectedPresetId) {
        setValidationError(
          t('settings.magpie.providers.selectPresetRequired', 'Choose a preset provider.')
        )
        return
      }
      if (selectedPreset?.requiresKey && presetApiKey.trim().length === 0) {
        setValidationError(
          t('settings.magpie.providers.keyRequired', 'Enter an API key for this preset.')
        )
        return
      }
      void onSubmit({
        mode: 'preset',
        preset: selectedPresetId,
        ...(presetApiKey.trim() ? { apiKey: presetApiKey.trim() } : {}),
        ...(presetCustomId.trim() ? { id: presetCustomId.trim() } : {})
      }).then((ok) => {
        if (ok) {
          setPresetApiKey('')
          setPresetCustomId('')
          onOpenChange(false)
        }
      })
      return
    }

    if (customName.trim().length === 0 || customUrl.trim().length === 0) {
      setValidationError(
        t('settings.magpie.providers.customRequired', 'Provider name and base URL are required.')
      )
      return
    }
    void onSubmit({
      mode: 'custom',
      name: customName.trim(),
      ...(customId.trim() ? { id: customId.trim() } : {}),
      endpointKind,
      url: customUrl.trim(),
      ...(customApiKey.trim() ? { apiKey: customApiKey.trim() } : {}),
      ...(customModels.trim() ? { models: customModels.trim() } : {})
    }).then((ok) => {
      if (ok) {
        setCustomName('')
        setCustomId('')
        setCustomUrl('')
        setCustomApiKey('')
        setCustomModels('')
        onOpenChange(false)
      }
    })
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogContent size="form" scrollable busy={busy} showCloseButton={false}>
        <DialogHeader>
          <DialogTitle>{t('settings.magpie.providers.addTitle', 'Add provider')}</DialogTitle>
          <DialogDescription>
            {t(
              'settings.magpie.providers.addDescription',
              'Add a built-in vendor preset or configure a custom OpenAI, Anthropic, or Gemini endpoint. Keys are sent via stdin and never written to CLI history.'
            )}
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-3 text-xs">
          <div className="flex items-center gap-1.5">
            <Button
              type="button"
              size="xs"
              variant={mode === 'preset' ? 'secondary' : 'ghost'}
              onClick={() => {
                setMode('preset')
                setValidationError(null)
              }}
            >
              {t('settings.magpie.providers.modePreset', 'Preset vendor')}
            </Button>
            <Button
              type="button"
              size="xs"
              variant={mode === 'custom' ? 'secondary' : 'ghost'}
              onClick={() => {
                setMode('custom')
                setValidationError(null)
              }}
            >
              {t('settings.magpie.providers.modeCustom', 'Custom endpoint')}
            </Button>
          </div>

          {mode === 'preset' ? (
            <div className="space-y-3">
              <div className="space-y-1.5">
                <Label htmlFor="magpie-preset-filter">
                  {t('settings.magpie.providers.presetFilter', 'Search presets')}
                </Label>
                <Input
                  id="magpie-preset-filter"
                  density="compact"
                  value={presetSearch}
                  onChange={(e) => setPresetSearch(e.target.value)}
                  placeholder={t(
                    'settings.magpie.providers.presetFilterPlaceholder',
                    'Filter by vendor or id...'
                  )}
                />
              </div>
              <div className="space-y-1.5">
                <Label>{t('settings.magpie.providers.presetLabel', 'Vendor preset')}</Label>
                <Select value={selectedPresetId} onValueChange={setSelectedPresetId}>
                  <SelectTrigger size="sm" className="w-full">
                    <SelectValue
                      placeholder={
                        presetsLoading
                          ? t('settings.magpie.providers.loadingPresets', 'Loading presets...')
                          : t('settings.magpie.providers.selectPreset', 'Select a vendor preset...')
                      }
                    />
                  </SelectTrigger>
                  <SelectContent>
                    {filteredPresets.map((preset) => (
                      <SelectItem key={preset.id} value={preset.id}>
                        {preset.name} ({preset.id})
                        {preset.added
                          ? ` — ${t('settings.magpie.providers.presetAdded', 'added')}`
                          : ''}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="magpie-preset-key">
                  {selectedPreset?.requiresKey
                    ? t('settings.magpie.providers.apiKeyRequired', 'API key')
                    : t('settings.magpie.providers.apiKeyOptional', 'API key (optional)')}
                </Label>
                <Input
                  id="magpie-preset-key"
                  type="password"
                  density="compact"
                  autoComplete="off"
                  value={presetApiKey}
                  onChange={(e) => setPresetApiKey(e.target.value)}
                  placeholder={t('settings.magpie.providers.apiKeyPlaceholder', 'sk-...')}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="magpie-preset-id">
                  {t('settings.magpie.providers.customIdOptional', 'Custom ID (optional)')}
                </Label>
                <Input
                  id="magpie-preset-id"
                  density="compact"
                  value={presetCustomId}
                  onChange={(e) => setPresetCustomId(e.target.value)}
                  placeholder={
                    selectedPresetId ||
                    t('settings.magpie.providers.customIdPlaceholder', 'my-provider')
                  }
                />
              </div>
            </div>
          ) : (
            <div className="space-y-3">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <Label htmlFor="magpie-custom-name">
                    {t('settings.magpie.providers.nameLabel', 'Display name')}
                  </Label>
                  <Input
                    id="magpie-custom-name"
                    density="compact"
                    value={customName}
                    onChange={(e) => setCustomName(e.target.value)}
                    placeholder={t('settings.magpie.providers.namePlaceholder', 'My Relay')}
                  />
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="magpie-custom-id">
                    {t('settings.magpie.providers.idLabel', 'Provider ID (optional)')}
                  </Label>
                  <Input
                    id="magpie-custom-id"
                    density="compact"
                    value={customId}
                    onChange={(e) => setCustomId(e.target.value)}
                    placeholder={t('settings.magpie.providers.idPlaceholder', 'my-relay')}
                  />
                </div>
              </div>
              <div className="space-y-1.5">
                <Label>{t('settings.magpie.providers.endpointKindLabel', 'API format')}</Label>
                <Select
                  value={endpointKind}
                  onValueChange={(value) => setEndpointKind(toEndpointKind(value))}
                >
                  <SelectTrigger size="sm" className="w-full">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="url">
                      {t('settings.magpie.providers.endpointUrl', 'OpenAI Chat Completions (url)')}
                    </SelectItem>
                    <SelectItem value="responses">
                      {t(
                        'settings.magpie.providers.endpointResponses',
                        'OpenAI Responses (responses)'
                      )}
                    </SelectItem>
                    <SelectItem value="anthropic">
                      {t(
                        'settings.magpie.providers.endpointAnthropic',
                        'Anthropic Messages (anthropic)'
                      )}
                    </SelectItem>
                    <SelectItem value="gemini">
                      {t('settings.magpie.providers.endpointGemini', 'Google Gemini (gemini)')}
                    </SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="magpie-custom-url">
                  {t('settings.magpie.providers.urlLabel', 'Base URL')}
                </Label>
                <Input
                  id="magpie-custom-url"
                  density="compact"
                  value={customUrl}
                  onChange={(e) => setCustomUrl(e.target.value)}
                  placeholder={t(
                    'settings.magpie.providers.urlPlaceholder',
                    'https://relay.example.com/v1'
                  )}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="magpie-custom-key">
                  {t('settings.magpie.providers.apiKeyOptional', 'API key (optional)')}
                </Label>
                <Input
                  id="magpie-custom-key"
                  type="password"
                  density="compact"
                  autoComplete="off"
                  value={customApiKey}
                  onChange={(e) => setCustomApiKey(e.target.value)}
                  placeholder={t('settings.magpie.providers.apiKeyPlaceholder', 'sk-...')}
                />
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="magpie-custom-models">
                  {t(
                    'settings.magpie.providers.modelsOptional',
                    'Models (optional, comma-separated)'
                  )}
                </Label>
                <Input
                  id="magpie-custom-models"
                  density="compact"
                  value={customModels}
                  onChange={(e) => setCustomModels(e.target.value)}
                  placeholder={t(
                    'settings.magpie.providers.modelsPlaceholder',
                    'gpt-5,deepseek-chat'
                  )}
                />
              </div>
            </div>
          )}

          {validationError ? (
            <p role="alert" className="text-destructive">
              {validationError}
            </p>
          ) : null}

          <DialogFooter>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              disabled={busy}
              onClick={() => onOpenChange(false)}
            >
              {t('components.ui.dialog.cancel', 'Cancel')}
            </Button>
            <Button type="submit" size="sm" disabled={busy}>
              {busy
                ? t('settings.magpie.providers.adding', 'Adding...')
                : t('settings.magpie.providers.addSubmit', 'Add provider')}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
