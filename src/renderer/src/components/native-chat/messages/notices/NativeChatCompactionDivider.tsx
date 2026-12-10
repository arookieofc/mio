import { ChevronRight, Minimize2 } from 'lucide-react'
import { NativeChatCompactionRow } from './NativeChatCompactionRow'
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible'
import { useIntlLocale, useTranslate, type Translate } from '@/i18n/use-translate'
import type { NativeChatTextBlock } from '../../../../../../shared/native-chat/native-chat-types'
import { NATIVE_CHAT_NOTICE_COPY } from '../../../../../../shared/native-chat/transcript/notices/native-chat-notice'
import { NativeChatMessageTimestamp } from '../rows/NativeChatMessageTimestamp'
import {
  readNativeChatCompactionReceipt,
  type NativeChatCompactionReceipt
} from './native-chat-compaction-receipt'

/** The compaction divider: the quiet rule, plus the host's own facts behind a disclosure. */
export function NativeChatCompactionDivider({
  block,
  timestamp = null
}: {
  block: NativeChatTextBlock
  timestamp?: number | null
}): React.JSX.Element {
  const t = useTranslate()
  const intlLocale = useIntlLocale()
  const receipt = readNativeChatCompactionReceipt(block)
  const label = t('components.native-chat.notices.compaction', NATIVE_CHAT_NOTICE_COPY.compaction)
  const counts = compactionCounts(receipt)

  return (
    <Collapsible>
      <NativeChatCompactionRow label={label}>
        <CollapsibleTrigger asChild>
          <button
            type="button"
            className="group/compaction inline-flex min-w-0 items-center gap-1.5 rounded-sm px-1 tabular-nums hover:text-chat-foreground focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring focus-visible:outline-none"
          >
            <Minimize2 aria-hidden className="size-3 shrink-0" />
            <span className="truncate">
              {counts ? `${label} · ${compactionRatioText(counts, intlLocale)}` : label}
            </span>
            <ChevronRight
              aria-hidden
              className="size-3.5 shrink-0 transition-transform group-data-[state=open]/compaction:rotate-90 motion-reduce:transition-none"
            />
          </button>
        </CollapsibleTrigger>
      </NativeChatCompactionRow>
      <CollapsibleContent animation="height">
        <div className="mx-auto mt-1.5 max-w-prose space-y-2 rounded-lg border border-border/60 bg-card/50 px-3 py-2.5 text-xs text-muted-foreground">
          {counts ? <CompressionBar counts={counts} intlLocale={intlLocale} t={t} /> : null}
          <div className="flex flex-wrap items-center gap-1.5">
            {receipt.trigger ? (
              <Pill>
                {t('components.native-chat.compaction.triggerPill', 'Trigger: {{value}}', {
                  value:
                    receipt.trigger === 'auto'
                      ? t('components.native-chat.compaction.triggerAuto', 'Automatic')
                      : t('components.native-chat.compaction.triggerManual', 'Manual')
                })}
              </Pill>
            ) : null}
            {!counts && receipt.beforeTokens !== null ? (
              <Pill>
                {t('components.native-chat.compaction.beforePill', 'Before: {{value}}', {
                  value: compactionTokenCount(receipt.beforeTokens, intlLocale)
                })}
              </Pill>
            ) : null}
            {!counts && receipt.afterTokens !== null ? (
              <Pill>
                {t('components.native-chat.compaction.afterPill', 'After: {{value}}', {
                  value: compactionTokenCount(receipt.afterTokens, intlLocale)
                })}
              </Pill>
            ) : null}
            {receipt.durationMs !== null ? (
              <Pill>
                {t('components.native-chat.compaction.durationPill', 'Took {{value}}', {
                  value: t('components.native-chat.compaction.seconds', '{{seconds}} s', {
                    seconds: new Intl.NumberFormat(intlLocale, {
                      maximumFractionDigits: 1
                    }).format(receipt.durationMs / 1000)
                  })
                })}
              </Pill>
            ) : null}
            {timestamp !== null ? (
              <Pill>
                <span>{t('components.native-chat.compaction.time', 'Compacted')}</span>
                <NativeChatMessageTimestamp
                  timestamp={timestamp}
                  className="text-2xs text-muted-foreground"
                />
              </Pill>
            ) : null}
          </div>
          <p className="text-2xs">
            {t(
              'components.native-chat.compaction.explanation',
              'Earlier context was compacted for the model. The full transcript above stays readable.'
            )}
          </p>
          {receipt.summary !== null ? (
            <p className="border-l-2 border-border pl-2.5 text-xs break-words whitespace-pre-wrap text-foreground">
              {receipt.summary}
            </p>
          ) : null}
        </div>
      </CollapsibleContent>
    </Collapsible>
  )
}

type CompactionCounts = { before: number; after: number; retainedPercent: number; reduced: number }

/** Both bounds are needed; a single reported count is shown as a pill instead of a fake bar. */
function compactionCounts(receipt: NativeChatCompactionReceipt): CompactionCounts | null {
  const { beforeTokens, afterTokens } = receipt
  if (beforeTokens === null || afterTokens === null || beforeTokens <= 0) {
    return null
  }
  return {
    before: beforeTokens,
    after: afterTokens,
    retainedPercent: Math.max(4, Math.min(100, Math.round((afterTokens / beforeTokens) * 100))),
    reduced: Math.max(0, Math.round((1 - afterTokens / beforeTokens) * 100))
  }
}

function compactionTokenCount(count: number, intlLocale: string): string {
  // Why: Chinese compact units jump straight to 万, which hides the k-scale comparison.
  const [unit, scale] =
    count >= 1_000_000
      ? (['M', 1_000_000] as const)
      : count >= 1_000
        ? (['k', 1_000] as const)
        : [null, 1]
  if (unit === null) {
    return new Intl.NumberFormat(intlLocale).format(count)
  }
  const value = new Intl.NumberFormat(intlLocale, { maximumFractionDigits: 1 }).format(
    count / scale
  )
  return `${value}${unit}`
}

function compactionRatioText(counts: CompactionCounts, intlLocale: string): string {
  return `${compactionTokenCount(counts.before, intlLocale)} → ${compactionTokenCount(counts.after, intlLocale)}`
}

function CompressionBar({
  counts,
  intlLocale,
  t
}: {
  counts: CompactionCounts
  intlLocale: string
  t: Translate
}): React.JSX.Element {
  return (
    <div className="space-y-1.5">
      <div aria-hidden className="h-1.5 w-full overflow-hidden rounded-full bg-muted">
        <div
          className="h-full rounded-full bg-foreground/60"
          style={{ width: `${counts.retainedPercent}%` }}
        />
      </div>
      <p className="tabular-nums">
        {t(
          'components.native-chat.compaction.reduced',
          '{{before}} → {{after}} tokens (-{{percent}}%)',
          {
            before: new Intl.NumberFormat(intlLocale).format(counts.before),
            after: new Intl.NumberFormat(intlLocale).format(counts.after),
            percent: counts.reduced
          }
        )}
      </p>
    </div>
  )
}

function Pill({ children }: { children: React.ReactNode }): React.JSX.Element {
  return (
    <span className="inline-flex items-center gap-1 rounded-md bg-muted/50 px-1.5 py-0.5 text-2xs text-foreground tabular-nums">
      {children}
    </span>
  )
}
