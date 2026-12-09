import { useState } from 'react'
import { Progress } from '@/components/ui/progress'
import { useTranslate } from '@/i18n/use-translate'
import { cn } from '@/lib/class-names'
import {
  formatContextTokenCount,
  keyContextUsageRows,
  type NativeChatContextUsageSummary
} from '../../../../../shared/native-chat/native-chat-context-usage-summary'
import { NativeChatContextMap } from './NativeChatContextMap'
import { nativeChatContextMapLayout } from './native-chat-context-map-model'

type ContextUsageView = 'list' | 'map'

/** Deferred rows sit outside the window, so they show tokens rather than a share of it. */
function ContextUsageRowList({
  rows,
  className
}: {
  rows: ReturnType<typeof keyContextUsageRows>
  className: string
}): React.JSX.Element {
  return (
    <ul className={cn('space-y-1 text-xs', className)}>
      {rows.map(({ key, row }) => (
        <li key={key} className="flex items-baseline justify-between gap-3">
          <span
            className={cn(
              'min-w-0 break-words',
              row.deferred ? 'text-muted-foreground' : 'text-foreground'
            )}
          >
            {row.name}
          </span>
          <span className="shrink-0 tabular-nums text-muted-foreground">
            {row.deferred ? formatContextTokenCount(row.tokens) : `${row.percentage}%`}
          </span>
        </li>
      ))}
    </ul>
  )
}

function ViewToggle({
  view,
  onChange
}: {
  view: ContextUsageView
  onChange: (view: ContextUsageView) => void
}): React.JSX.Element {
  const t = useTranslate()
  const options: { value: ContextUsageView; label: string }[] = [
    { value: 'list', label: t('components.native-chat.contextUsage.listView', 'List') },
    { value: 'map', label: t('components.native-chat.contextUsage.mapView', 'Map') }
  ]
  return (
    <div
      role="group"
      aria-label={t('components.native-chat.contextUsage.viewLabel', 'Context breakdown view')}
      className="inline-flex shrink-0 items-center rounded-md border border-border/50 bg-muted/70 p-0.5"
    >
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          data-context-usage-view-option={option.value}
          aria-pressed={view === option.value}
          onClick={() => onChange(option.value)}
          className={cn(
            'rounded-sm px-2 py-0.5 text-2xs transition-colors motion-reduce:transition-none',
            'focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring',
            view === option.value
              ? 'bg-background font-medium text-foreground shadow-xs'
              : 'text-muted-foreground hover:text-foreground'
          )}
        >
          {option.label}
        </button>
      ))}
    </div>
  )
}

/** The ring's popover body: one surface, a List | Map switch, and the provider's real rows. */
export function NativeChatContextUsagePanel({
  usage,
  filled,
  label,
  initialView = 'list'
}: {
  usage: NativeChatContextUsageSummary
  filled: number
  label: string
  initialView?: ContextUsageView
}): React.JSX.Element {
  const t = useTranslate()
  const [view, setView] = useState<ContextUsageView>(initialView)
  const usedLabel = formatContextTokenCount(usage.usedTokens)
  const windowLabel = formatContextTokenCount(usage.windowTokens)
  const rows = keyContextUsageRows(usage.rows)
  const counted = rows.filter(({ row }) => !row.deferred)
  const deferred = rows.filter(({ row }) => row.deferred)
  const mapLayout = view === 'map' ? nativeChatContextMapLayout(usage) : null
  return (
    <div className="p-4">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <div className="text-sm font-medium text-foreground">
            {t('components.native-chat.contextUsage.title', 'Context')}
          </div>
          <div className="mt-0.5 tabular-nums text-xs text-muted-foreground">
            {usedLabel}/{windowLabel} · {usage.percentage}%
          </div>
        </div>
        <ViewToggle view={view} onChange={setView} />
      </div>
      <Progress value={filled} aria-label={label} className="mt-2 h-1.5" />
      {usage.estimated ? (
        <p className="mt-2 text-2xs text-muted-foreground">
          {t('components.native-chat.contextUsage.estimated', 'Estimated from the last response.')}
        </p>
      ) : null}
      <div className="mt-2" data-native-chat-context-usage-view={view}>
        {view === 'map' && mapLayout ? (
          <NativeChatContextMap layout={mapLayout} usagePercentage={usage.percentage} />
        ) : counted.length > 0 ? (
          <ContextUsageRowList rows={counted} className="" />
        ) : (
          <p className="break-words text-xs text-muted-foreground">
            {t(
              'components.native-chat.contextUsage.mapUnavailable',
              'No breakdown is available yet.'
            )}
          </p>
        )}
      </div>
      {deferred.length > 0 && view === 'list' ? (
        <div className="mt-3 border-t border-border/50 pt-3">
          <p className="text-2xs text-muted-foreground">
            {t(
              'components.native-chat.contextUsage.deferredNote',
              'Loaded on demand. Not counted in the used total.'
            )}
          </p>
          <ContextUsageRowList rows={deferred} className="mt-2" />
        </div>
      ) : null}
    </div>
  )
}
