import { useContext } from 'react'
import { Languages } from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue
} from '@/components/ui/select'
import { useIntlLocale, useTranslate } from '@/i18n/use-translate'
import { SUPPORTED_UI_LOCALES } from '../../../../../shared/i18n/ui-locale'
import { ReadingTranslationContext } from './reading-translation-context'

export function ReadingTranslationToolbar() {
  const controls = useContext(ReadingTranslationContext)
  const t = useTranslate()
  const locale = useIntlLocale()
  if (!controls) {
    return null
  }
  const names = new Intl.DisplayNames([locale], { type: 'language' })
  return (
    <div className="flex flex-wrap items-center justify-end gap-2">
      <Button
        variant="ghost-muted"
        size="sm"
        disabled={controls.checking}
        aria-pressed={controls.mode.page}
        onClick={controls.togglePage}
      >
        <Languages aria-hidden />
        {controls.mode.page
          ? t('githubReading.pageOriginal', 'Show original discussion')
          : t('githubReading.page', 'Translate discussion')}
      </Button>
      <Select value={controls.preference} onValueChange={controls.changeLanguage}>
        <SelectTrigger size="xs" aria-label={t('githubReading.language', 'Translation language')}>
          <SelectValue />
        </SelectTrigger>
        <SelectContent>
          <SelectItem value="auto">
            {t('githubReading.appLanguage', 'App language ({{language}})', {
              language: names.of(locale) ?? locale
            })}
          </SelectItem>
          {SUPPORTED_UI_LOCALES.map((item) => (
            <SelectItem key={item} value={item}>
              {names.of(item) ?? item}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  )
}
