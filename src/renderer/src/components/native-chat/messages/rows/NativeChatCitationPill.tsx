import { FileText, Globe, Quote } from 'lucide-react'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { TextTooltip } from '@/components/ui/tooltip'
import { cn } from '@/lib/class-names'
import { useTranslate } from '@/i18n/use-translate'
import { NativeChatToolFileTarget } from '../../tools/lines/NativeChatToolFileTarget'
import { useNativeChatLinkClick } from '../../links/actions/native-chat-link-click-context'
import type { NativeChatCitationSource } from './native-chat-citation-model'

function CitationSourceBody({ source }: { source: NativeChatCitationSource }): React.JSX.Element {
  const t = useTranslate()
  const onLinkClick = useNativeChatLinkClick()
  const Icon = source.kind === 'web' ? Globe : FileText
  return (
    <div className="space-y-1.5 p-3">
      <p className="flex min-w-0 items-center gap-1.5 text-xs font-medium text-foreground">
        <Icon className="size-3.5 shrink-0 text-muted-foreground" aria-hidden />
        <span className="min-w-0 truncate">{source.title}</span>
      </p>
      {source.kind === 'web' && source.url ? (
        onLinkClick ? (
          <a
            href={source.url}
            target="_blank"
            rel="noreferrer"
            className="block truncate font-mono text-xs text-muted-foreground underline underline-offset-2 hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            onClick={(event) => onLinkClick(event, source.url ?? '')}
            onAuxClick={(event) => {
              if (event.button === 1) {
                onLinkClick(event, source.url ?? '')
              }
            }}
          >
            {source.location}
          </a>
        ) : (
          <p className="truncate font-mono text-xs text-muted-foreground">{source.location}</p>
        )
      ) : source.path ? (
        <NativeChatToolFileTarget
          path={source.path}
          label={source.location}
          className="block truncate font-mono text-xs text-muted-foreground"
        />
      ) : null}
      {source.quote ? (
        <blockquote className="flex items-start gap-1.5 border-l-2 border-border pl-2 text-xs text-muted-foreground">
          <Quote className="mt-0.5 size-3 shrink-0" aria-hidden />
          <span className="min-w-0 whitespace-pre-wrap break-words">{source.quote}</span>
        </blockquote>
      ) : null}
      <p className="text-3xs uppercase tracking-wide text-muted-foreground">
        {source.kind === 'web'
          ? t('components.native-chat.citation.webSource', 'Web source')
          : t('components.native-chat.citation.fileSource', 'File source')}
      </p>
    </div>
  )
}

/** One numbered, quiet source pill; the popover carries the title, location and any quoted excerpt. */
export function NativeChatCitationPill({
  source,
  index
}: {
  source: NativeChatCitationSource
  index: number
}): React.JSX.Element {
  const t = useTranslate()
  const label = t('components.native-chat.citation.source', 'Source')
  return (
    <Popover>
      <TextTooltip text={`${source.title} · ${source.location}`}>
        <PopoverTrigger asChild>
          <button
            type="button"
            data-native-chat-citation-pill
            aria-label={`${label} ${index}: ${source.title}`}
            className="inline-flex h-5 max-w-40 items-center gap-1 rounded-full border border-border px-1.5 font-mono text-3xs tabular-nums text-chat-foreground-faint transition-colors hover:bg-accent hover:text-chat-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring motion-reduce:transition-none"
          >
            <span aria-hidden>{index}</span>
            <span className="min-w-0 truncate font-sans">{source.location}</span>
          </button>
        </PopoverTrigger>
      </TextTooltip>
      <PopoverContent align="start" className="w-96 max-w-[calc(100vw-2rem)]">
        <CitationSourceBody source={source} />
      </PopoverContent>
    </Popover>
  )
}

/** A quiet footer of source pills, or nothing at all when no structured source exists. */
export function NativeChatCitationPills({
  sources,
  className
}: {
  sources: readonly NativeChatCitationSource[]
  className?: string
}): React.JSX.Element | null {
  const t = useTranslate()
  if (sources.length === 0) {
    return null
  }
  return (
    <div className={cn('mt-1.5 flex flex-wrap items-center gap-1', className)}>
      <span className="text-3xs uppercase tracking-wide text-chat-foreground-faint">
        {t('components.native-chat.citation.sources', 'Sources')}
      </span>
      {sources.map((source, index) => (
        <NativeChatCitationPill key={source.id} source={source} index={index + 1} />
      ))}
    </div>
  )
}
