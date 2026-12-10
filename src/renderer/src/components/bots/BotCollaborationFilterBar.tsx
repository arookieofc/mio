import { ToggleGroup, ToggleGroupItem } from '@/components/ui/toggle-group'
import { useIntlLocale, useTranslate } from '@/i18n/use-translate'
import {
  BOT_COLLABORATION_FILTERS,
  type BotCollaborationFilter
} from './bot-collaboration-filter-model'

export function BotCollaborationFilterBar({
  value,
  counts,
  onChange
}: {
  value: BotCollaborationFilter
  counts: Record<BotCollaborationFilter, number>
  onChange: (value: BotCollaborationFilter) => void
}): React.JSX.Element {
  const t = useTranslate()
  const number = new Intl.NumberFormat(useIntlLocale())
  const labels = {
    all: t('bots.collaboration.all', 'All'),
    handoffs: t('bots.collaboration.handoffs', 'Handoffs'),
    questions: t('bots.collaboration.questions', 'Questions'),
    results: t('bots.collaboration.results', 'Results'),
    files: t('bots.collaboration.files', 'Files')
  }
  return (
    <ToggleGroup
      type="single"
      size="xs"
      variant="segmented-filter"
      spacing={0.5}
      value={value}
      onValueChange={(next) => {
        const filter = BOT_COLLABORATION_FILTERS.find((entry) => entry === next)
        if (filter) {
          onChange(filter)
        }
      }}
      aria-label={t('bots.collaboration.filter', 'Filter activity')}
      className="mb-2.5"
    >
      {BOT_COLLABORATION_FILTERS.map((filter) => (
        <ToggleGroupItem key={filter} size="xs" value={filter}>
          {labels[filter]} <span className="tabular-nums">{number.format(counts[filter])}</span>
        </ToggleGroupItem>
      ))}
    </ToggleGroup>
  )
}
