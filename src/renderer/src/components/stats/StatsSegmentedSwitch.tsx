import { cn } from '@/lib/class-names'

type StatsSegmentedOption<T extends string> = {
  value: T
  label: string
  disabled?: boolean
}

type StatsSegmentedSwitchProps<T extends string> = {
  value: T
  options: readonly StatsSegmentedOption<T>[]
  onChange: (value: T) => void
  ariaLabel: string
  disabled?: boolean
}

/** A recessed tray with a lifted active pill; plain buttons, so `data-state` never hides the selection. */
export function StatsSegmentedSwitch<T extends string>({
  value,
  options,
  onChange,
  ariaLabel,
  disabled
}: StatsSegmentedSwitchProps<T>): React.JSX.Element {
  return (
    <div
      role="tablist"
      aria-label={ariaLabel}
      className="inline-flex shrink-0 items-center rounded-md border border-border/50 bg-muted/70 p-0.5"
    >
      {options.map((option) => {
        const active = option.value === value
        return (
          <button
            key={option.value}
            type="button"
            role="tab"
            aria-selected={active}
            disabled={disabled || option.disabled}
            onClick={() => onChange(option.value)}
            className={cn(
              'rounded-md px-2.5 py-1 text-xs transition-colors motion-reduce:transition-none focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
              active
                ? 'bg-background font-medium text-foreground shadow-xs'
                : 'text-muted-foreground hover:text-foreground disabled:pointer-events-none disabled:opacity-50'
            )}
          >
            {option.label}
          </button>
        )
      })}
    </div>
  )
}
