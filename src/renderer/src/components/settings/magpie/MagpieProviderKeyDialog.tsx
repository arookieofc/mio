import { useState } from 'react'
import { useTranslate } from '@/i18n/use-translate'
import type { MagpieProviderSummary } from '../../../../../shared/magpie/magpie-types'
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

type MagpieProviderKeyDialogProps = {
  provider: MagpieProviderSummary | null
  busy: boolean
  onClose: () => void
  onSubmit: (id: string, apiKey: string) => Promise<boolean>
}

export function MagpieProviderKeyDialog({
  provider,
  busy,
  onClose,
  onSubmit
}: MagpieProviderKeyDialogProps): React.JSX.Element {
  const t = useTranslate()
  const [apiKey, setApiKey] = useState('')

  const handleSubmit = (event: React.FormEvent): void => {
    event.preventDefault()
    if (!provider || apiKey.trim().length === 0) {
      return
    }
    void onSubmit(provider.id, apiKey.trim()).then((ok) => {
      if (ok) {
        setApiKey('')
        onClose()
      }
    })
  }

  return (
    <Dialog
      open={provider !== null}
      onOpenChange={(open) => {
        if (!open) {
          setApiKey('')
          onClose()
        }
      }}
    >
      <DialogContent size="confirm" busy={busy} showCloseButton={false}>
        <DialogHeader>
          <DialogTitle>
            {t('settings.magpie.providers.keyDialogTitle', 'Update API key')}
          </DialogTitle>
          <DialogDescription>
            {provider
              ? t(
                  'settings.magpie.providers.keyDialogDescription',
                  'Enter a new API key for {{name}} ({{id}}). Existing keys are never shown.',
                  { name: provider.name, id: provider.id }
                )
              : ''}
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-3 text-xs">
          <div className="space-y-1.5">
            <Label htmlFor="magpie-provider-new-key">
              {t('settings.magpie.providers.apiKeyRequired', 'API key')}
            </Label>
            <Input
              id="magpie-provider-new-key"
              type="password"
              density="compact"
              autoComplete="off"
              autoFocus
              value={apiKey}
              onChange={(e) => setApiKey(e.target.value)}
              placeholder={t('settings.magpie.providers.apiKeyPlaceholder', 'sk-...')}
            />
          </div>
          <DialogFooter>
            <Button type="button" variant="ghost" size="sm" disabled={busy} onClick={onClose}>
              {t('components.ui.dialog.cancel', 'Cancel')}
            </Button>
            <Button type="submit" size="sm" disabled={busy || apiKey.trim().length === 0}>
              {busy
                ? t('settings.magpie.providers.savingKey', 'Updating...')
                : t('settings.magpie.providers.saveKey', 'Update key')}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
