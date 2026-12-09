import React, { useMemo } from 'react'
import { ListTree } from 'lucide-react'
import { cn } from '@/lib/class-names'
import { motionSafeScrollBehavior } from '@/hooks/theme/usePrefersReducedMotion'
import { useTranslate } from '@/i18n/use-translate'
import { summarizeNativeChatReasoning } from './native-chat-reasoning-summary-model'

function scrollToHeading(body: HTMLElement, headingIndex: number): void {
  const headings = body.querySelectorAll<HTMLElement>('[role="heading"]')
  const target = headings[headingIndex]
  if (!target) {
    return
  }
  target.scrollIntoView({
    block: 'start',
    behavior: motionSafeScrollBehavior()
  })
  target.focus({ preventScroll: true })
}

/**
 * A quiet outline of an open reasoning block: an honest heading/step count and heading pills
 * that scroll the rendered body. Rendered inside the expanded content, so the body is mounted.
 */
export function NativeChatReasoningSummaryStrip({
  markdown,
  bodyRef
}: {
  markdown: string
  bodyRef: React.RefObject<HTMLElement | null>
}): React.JSX.Element | null {
  const t = useTranslate()
  const summary = useMemo(() => summarizeNativeChatReasoning(markdown), [markdown])
  const headingCount = summary.headings.length
  const stepCount = headingCount > 0 ? headingCount : summary.numberedSteps
  // The headline owns any recorded duration; with nothing to outline there is nothing to add.
  if (stepCount === 0) {
    return null
  }
  const jump = (headingIndex: number): void => {
    const body = bodyRef.current
    if (body) {
      scrollToHeading(body, headingIndex)
    }
  }
  return (
    <div className="mb-1 flex min-w-0 flex-wrap items-center gap-1 text-2xs text-chat-foreground-faint">
      <span className="inline-flex shrink-0 items-center gap-1">
        <ListTree aria-hidden className="size-3" />
        {stepCount > 0 ? (
          <span className="tabular-nums">
            {headingCount > 0
              ? t('components.native-chat.reasoningHeadings', '{{count}} headings', {
                  count: headingCount,
                  defaultValue_one: '{{count}} heading'
                })
              : t('components.native-chat.reasoningSteps', '{{count}} steps', {
                  count: stepCount,
                  defaultValue_one: '{{count}} step'
                })}
          </span>
        ) : null}
      </span>
      {headingCount > 0 ? (
        <span className="flex min-w-0 flex-wrap items-center gap-0.5">
          {summary.headings.map((heading) => (
            <button
              key={heading.headingIndex}
              type="button"
              onClick={() => jump(heading.headingIndex)}
              className={cn(
                'min-h-5 max-w-full truncate rounded px-1.5 text-left text-2xs text-chat-foreground-faint transition-colors',
                'hover:bg-accent/20 hover:text-chat-foreground-strong',
                'focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none',
                'motion-reduce:transition-none',
                heading.level >= 4 && 'pl-2.5'
              )}
            >
              {heading.text}
            </button>
          ))}
        </span>
      ) : null}
    </div>
  )
}
