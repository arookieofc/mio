import { GitCompareArrows } from 'lucide-react'
import { Toggle } from '../ui/toggle'
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '../ui/tooltip'
import { useTranslate } from '@/i18n/use-translate'

export function UsageDailyComparePriorToggle({
  pressed,
  available,
  onPressedChange
}: {
  pressed: boolean
  available: boolean
  onPressedChange: (pressed: boolean) => void
}): React.JSX.Element {
  const t = useTranslate()
  return (
    <TooltipProvider>
      <Tooltip>
        <TooltipTrigger asChild>
          <span className="inline-flex">
            <Toggle
              variant="chip"
              size="xs"
              pressed={pressed}
              disabled={!available}
              aria-label={t(
                'components.stats.usageDailyChart.comparePrior',
                'Compare the prior period'
              )}
              onClick={() => onPressedChange(!pressed)}
            >
              <GitCompareArrows className="size-3" aria-hidden />
              {t('components.stats.usageDailyChart.comparePriorShort', 'Compare prior')}
            </Toggle>
          </span>
        </TooltipTrigger>
        <TooltipContent side="top" sideOffset={6}>
          {available
            ? t(
                'components.stats.usageDailyChart.comparePriorHint',
                'Overlay the same-length period before the displayed days.'
              )
            : t(
                'components.stats.usageDailyChart.comparePriorUnavailable',
                'No earlier recorded days fall inside this chart’s range.'
              )}
        </TooltipContent>
      </Tooltip>
    </TooltipProvider>
  )
}
