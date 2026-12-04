import React from 'react'
import { cn } from '@/lib/class-names'
import {
  formatAutomationLastRunCell,
  type AutomationLastRunSnapshot
} from './automation-list-last-run'
import { useIntlLocale, useTranslate } from '@/i18n/use-translate'
import { TextTooltip } from '@/components/ui/tooltip'

export function AutomationListLastRunCell({
  snapshot,
  now
}: {
  snapshot: AutomationLastRunSnapshot
  now: number
}): React.JSX.Element {
  const t = useTranslate()
  const intlLocale = useIntlLocale()
  const cell = formatAutomationLastRunCell(snapshot, now, t, intlLocale)
  const failed = cell.tone === 'failed'
  return (
    <TextTooltip text={cell.title}>
      <span
        className={cn(
          'inline-flex min-w-0 items-center gap-1.5 truncate',
          failed ? 'text-destructive' : 'text-muted-foreground'
        )}
      >
        {cell.tone !== 'never' ? (
          <span
            className={cn(
              'size-1.5 shrink-0 rounded-full',
              failed ? 'bg-destructive' : 'bg-muted-foreground/70'
            )}
            aria-hidden="true"
          />
        ) : null}
        <span className="truncate">{cell.text}</span>
      </span>
    </TextTooltip>
  )
}
