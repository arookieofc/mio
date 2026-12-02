import React from 'react'
import { LoaderCircle, Pencil } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { LoadingSpinner } from '@/components/ui/LoadingSpinner'
import { PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { cn } from '@/lib/class-names'

export function GHEditSectionMetadataHeading({
  title,
  sidebar,
  children
}: {
  title: string
  sidebar: boolean
  children?: React.ReactNode
}): React.JSX.Element {
  return (
    <div
      className={cn(
        'flex items-center justify-between font-semibold text-muted-foreground',
        sidebar ? 'min-h-6 gap-2 text-xs' : 'mb-2 text-2xs leading-normal tracking-wider uppercase'
      )}
    >
      {sidebar ? <h2 className="min-w-0 wrap-anywhere">{title}</h2> : <span>{title}</span>}
      {children}
    </div>
  )
}

export function GHEditSectionMetadataPickerContent({
  align,
  children
}: {
  align: 'start' | 'end'
  children: React.ReactNode
}): React.JSX.Element {
  return (
    <PopoverContent wheelScroll align={align} className={align === 'end' ? 'w-60' : 'w-52'}>
      <div className="popover-scroll-content scrollbar-sleek p-1">{children}</div>
    </PopoverContent>
  )
}

export function GHEditSectionMetadataEditTrigger({
  label,
  sidebar,
  isPending,
  disabled
}: {
  label: string
  sidebar: boolean
  isPending: boolean
  disabled: boolean
}): React.JSX.Element {
  if (!sidebar) {
    return (
      <PopoverTrigger asChild>
        <button
          type="button"
          disabled={disabled}
          aria-label={label}
          className="rounded p-0.5 text-muted-foreground transition hover:bg-accent hover:text-foreground disabled:opacity-50"
        >
          {isPending ? (
            <LoaderCircle className="size-3 animate-spin" />
          ) : (
            <Pencil className="size-3" />
          )}
        </button>
      </PopoverTrigger>
    )
  }

  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <PopoverTrigger asChild>
          <Button
            type="button"
            disabled={disabled}
            aria-label={label}
            size="icon-xs"
            variant="ghost-muted-disclosure"
          >
            {isPending ? <LoadingSpinner /> : <Pencil aria-hidden="true" />}
          </Button>
        </PopoverTrigger>
      </TooltipTrigger>
      <TooltipContent side="top" sideOffset={4}>
        {label}
      </TooltipContent>
    </Tooltip>
  )
}
