import type { JSX } from 'react'
import { cn } from '@/lib/class-names'

export type AutomationSegmentedOption<T extends string> = { value: T; label: string }

/** A recessed pill tray with one lifted active segment, matching the chat changes switch. */
export function AutomationSegmentedSwitch<T extends string>({
  options,
  value,
  onChange,
  label,
  className
}: {
  options: readonly AutomationSegmentedOption<T>[]
  value: T
  onChange: (value: T) => void
  label: string
  className?: string
}): JSX.Element {
  return (
    <div
      role="tablist"
      aria-label={label}
      className={cn(
        'inline-flex w-fit shrink-0 items-center gap-0.5 rounded-lg border border-border/50 bg-muted/70 p-0.5',
        className
      )}
    >
      {options.map((option) => {
        const active = option.value === value
        return (
          <button
            key={option.value}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(option.value)}
            className={cn(
              'min-w-0 cursor-pointer truncate rounded-md px-2 py-0.5 text-xs transition-colors outline-none motion-reduce:transition-none focus-visible:ring-2 focus-visible:ring-ring',
              active
                ? 'bg-background font-medium text-foreground shadow-xs'
                : 'text-muted-foreground hover:text-foreground'
            )}
          >
            {option.label}
          </button>
        )
      })}
    </div>
  )
}
