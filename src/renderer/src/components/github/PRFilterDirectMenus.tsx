import React, { useEffect, useRef } from 'react'
import { ChevronDown } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { focusPickerSearch } from '@/components/github/PRFilterPickers'
import {
  SectionPicker,
  type PRFilterChange,
  type SectionKey,
  type buildSectionRows
} from '@/components/github/PRFilterSections'
import { useTranslate } from '@/i18n/use-translate'

type Props = {
  rows: ReturnType<typeof buildSectionRows>
  openSection: SectionKey | null
  hasRepository: boolean
  filtersTriggerRef: React.RefObject<HTMLButtonElement | null>
  pickerProps: Omit<React.ComponentProps<typeof SectionPicker>, 'section' | 'onBack' | 'onSelect'>
  onOpenChange: (section: SectionKey, open: boolean) => void
  onChange: (change: PRFilterChange) => void
}

export function PRFilterDirectMenus({
  rows,
  openSection,
  hasRepository,
  filtersTriggerRef,
  pickerProps,
  onOpenChange,
  onChange
}: Props): React.JSX.Element {
  const t = useTranslate()
  const controlsRef = useRef<HTMLDivElement>(null)
  useEffect(() => {
    const controls = controlsRef.current
    if (!controls || openSection === null) {
      return
    }
    const observer = new ResizeObserver(([entry]) => {
      if (entry?.contentRect.width === 0) {
        onOpenChange(openSection, false)
        filtersTriggerRef.current?.focus({ preventScroll: true })
      }
    })
    observer.observe(controls)
    return () => observer.disconnect()
  }, [filtersTriggerRef, onOpenChange, openSection])

  return (
    <div ref={controlsRef} className="hidden items-center gap-0.5 @min-[56rem]/rail-page:flex">
      {rows.map(({ key, label, value }) => {
        const open = openSection === key
        const canChooseLabels = hasRepository || Boolean(value)
        if (key === 'label' && !canChooseLabels && !open) {
          return null
        }
        const triggerLabel =
          key === 'reviewer' ? t('auto.components.TaskPage.a04c137bb7', 'Reviewer') : label
        return (
          <Popover key={key} open={open} onOpenChange={(next) => onOpenChange(key, next)}>
            <PopoverTrigger asChild>
              <Button
                type="button"
                variant={value ? 'ghost' : 'ghost-muted-disclosure'}
                size="toolbar"
                aria-description={value ?? undefined}
              >
                {triggerLabel}
                <ChevronDown className="size-3" aria-hidden />
              </Button>
            </PopoverTrigger>
            <PopoverContent
              tone="menu"
              align="start"
              className="w-72 max-w-(--radix-popover-content-available-width)"
              aria-label={triggerLabel}
              onOpenAutoFocus={(event) => {
                focusPickerSearch(event.target)
                event.preventDefault()
              }}
              onCloseAutoFocus={(event) => {
                // A newly opened sibling can focus its search before this menu finishes closing.
                if (document.activeElement !== document.body) {
                  event.preventDefault()
                } else if (key === 'label' && !canChooseLabels) {
                  event.preventDefault()
                  filtersTriggerRef.current?.focus({ preventScroll: true })
                }
              }}
            >
              <SectionPicker
                {...pickerProps}
                section={key}
                onSelect={(change) => {
                  onChange(change)
                  if (key === 'assignee' || key === 'reviewer') {
                    onOpenChange(key, false)
                  }
                }}
              />
            </PopoverContent>
          </Popover>
        )
      })}
    </div>
  )
}
