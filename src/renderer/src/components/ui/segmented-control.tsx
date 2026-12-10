import { useRef, type ReactNode } from 'react'
import { cn } from '@/lib/class-names'

export type SegmentedControlOption<T extends string> = {
  value: T
  label: ReactNode
  count?: number | string
  icon?: ReactNode
  disabled?: boolean
  title?: string
  testId?: string
  /** Keeps existing callers' data hooks without widening the shared API. */
  dataAttributes?: Record<`data-${string}`, string | undefined>
}

type SegmentedControlProps<T extends string> = {
  value: T | undefined
  options: readonly SegmentedControlOption<T>[]
  onValueChange: (value: T) => void
  ariaLabel: string
  selectionMode?: 'single' | 'toggleable'
  size?: 'xs' | 'sm'
  layout?: 'inline' | 'grid'
  wrap?: boolean
  disabled?: boolean
  stopPropagation?: boolean
  className?: string
}

const MOVE_KEYS = new Set(['ArrowLeft', 'ArrowRight', 'Home', 'End'])

/** A recessed tray with one lifted segment: WAI-ARIA tabs, or pressed filters that can clear. */
export function SegmentedControl<T extends string>({
  value,
  options,
  onValueChange,
  ariaLabel,
  selectionMode = 'single',
  size = 'sm',
  layout = 'inline',
  wrap = false,
  disabled = false,
  stopPropagation = false,
  className
}: SegmentedControlProps<T>): React.JSX.Element {
  const buttons = useRef(new Map<T, HTMLButtonElement>())
  const activeIndex = options.findIndex((option) => option.value === value)
  const firstEnabledIndex = options.findIndex((option) => !option.disabled)
  const tabStopIndex =
    activeIndex !== -1 && !options[activeIndex]?.disabled ? activeIndex : firstEnabledIndex

  const handleKeyDown = (event: React.KeyboardEvent<HTMLDivElement>): void => {
    if (disabled || selectionMode !== 'single' || !MOVE_KEYS.has(event.key)) {
      return
    }
    const enabled = options
      .map((option, index) => ({ option, index }))
      .filter(({ option }) => !option.disabled)
    if (enabled.length === 0) {
      return
    }
    const focusedButton = event.target instanceof Element ? event.target.closest('button') : null
    const focusedIndex = options.findIndex(
      (option) => buttons.current.get(option.value) === focusedButton
    )
    const currentPosition = enabled.findIndex(({ index }) => index === focusedIndex)
    const target = (() => {
      if (event.key === 'Home') {
        return enabled[0]
      }
      if (event.key === 'End') {
        return enabled.at(-1)
      }
      const direction = event.key === 'ArrowRight' ? 1 : -1
      const from = currentPosition !== -1 ? currentPosition : direction === 1 ? -1 : 0
      return enabled[(from + direction + enabled.length) % enabled.length]
    })()
    if (!target) {
      return
    }
    event.preventDefault()
    buttons.current.get(target.option.value)?.focus()
    onValueChange(target.option.value)
  }

  return (
    <div
      data-slot="segmented-control"
      data-selection-mode={selectionMode}
      role={selectionMode === 'single' ? 'tablist' : 'group'}
      aria-label={ariaLabel}
      aria-disabled={disabled || undefined}
      onKeyDown={handleKeyDown}
      className={cn(
        'shrink-0 rounded-lg border border-border/50 bg-muted/70 p-0.5',
        layout === 'grid'
          ? 'grid w-full auto-cols-fr grid-flow-col gap-0.5'
          : cn('inline-flex w-fit items-center gap-0.5', wrap && 'flex-wrap'),
        className
      )}
    >
      {options.map((option, index) => {
        const active = option.value === value
        const optionDisabled = disabled || option.disabled
        return (
          <button
            key={option.value}
            ref={(node) => {
              if (node) {
                buttons.current.set(option.value, node)
              } else {
                buttons.current.delete(option.value)
              }
            }}
            type="button"
            role={selectionMode === 'single' ? 'tab' : undefined}
            aria-selected={selectionMode === 'single' ? active : undefined}
            aria-pressed={selectionMode === 'toggleable' ? active : undefined}
            tabIndex={selectionMode === 'single' ? (index === tabStopIndex ? 0 : -1) : undefined}
            disabled={optionDisabled}
            title={option.title}
            data-testid={option.testId}
            {...option.dataAttributes}
            onClick={(event) => {
              if (stopPropagation) {
                event.stopPropagation()
              }
              onValueChange(option.value)
            }}
            className={cn(
              'inline-flex min-w-0 cursor-pointer items-center justify-center gap-1 rounded-md whitespace-nowrap transition-colors motion-reduce:transition-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none disabled:pointer-events-none disabled:opacity-50 pointer-coarse:min-h-9',
              size === 'sm' ? 'px-2.5 py-1 text-xs' : 'px-2 py-0.5 text-xs',
              layout === 'grid' && 'w-full',
              active
                ? 'bg-background font-medium text-foreground shadow-xs'
                : 'text-muted-foreground hover:text-foreground'
            )}
          >
            {option.icon ? (
              <span className="inline-flex shrink-0 items-center">{option.icon}</span>
            ) : null}
            {option.label !== null && option.label !== undefined && option.label !== '' ? (
              <span className="min-w-0 truncate">{option.label}</span>
            ) : null}
            {option.count === undefined ? null : (
              <span className="shrink-0 text-3xs tabular-nums opacity-70">{option.count}</span>
            )}
          </button>
        )
      })}
    </div>
  )
}
