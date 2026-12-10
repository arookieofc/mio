import { ChevronRight } from 'lucide-react'
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible'
import { cn } from '@/lib/class-names'
import { useTranslate } from '@/i18n/use-translate'

export function DiffCommentContextDisclosure({
  label,
  context,
  defaultOpen = false,
  onOpenChange,
  className
}: {
  label?: string
  context?: string
  defaultOpen?: boolean
  onOpenChange?: () => void
  className?: string
}): React.JSX.Element | null {
  const t = useTranslate()
  if (!context?.trim()) {
    return null
  }
  return (
    <Collapsible
      className={cn('mb-2 min-w-0', className)}
      defaultOpen={defaultOpen}
      onOpenChange={() => onOpenChange?.()}
    >
      <CollapsibleTrigger asChild>
        <button
          type="button"
          className="group flex min-h-7 w-full min-w-0 items-center gap-1.5 rounded-md px-1 text-left text-2xs text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
        >
          <ChevronRight
            aria-hidden="true"
            className="size-3 shrink-0 transition-transform motion-reduce:transition-none group-data-[state=open]:rotate-90"
          />
          <span className="min-w-0 break-words">
            {label ?? t('diffComments.context.label', 'Code context')}
          </span>
        </button>
      </CollapsibleTrigger>
      <CollapsibleContent animation="none">
        <pre className="scrollbar-sleek mt-1 max-h-40 overflow-auto whitespace-pre-wrap break-words rounded-md bg-muted/45 px-2.5 py-2 font-mono text-2xs leading-relaxed text-muted-foreground">
          {context}
        </pre>
      </CollapsibleContent>
    </Collapsible>
  )
}
