import { useEffect, useRef, useState } from 'react'
import {
  Command,
  CommandEmpty,
  CommandInput,
  CommandItem,
  CommandList
} from '@/components/ui/command'
import { Popover, PopoverAnchor, PopoverContent } from '@/components/ui/popover'
import { useTranslate } from '@/i18n/use-translate'
import type { EditorSourceCodeEditRequest } from '@/store/code-intelligence/code-intelligence-types'
import { useCodeIntelligenceStore } from '@/store/code-intelligence/use-code-intelligence-store'

export function SourceCodeEditPopover({ request }: { request: EditorSourceCodeEditRequest }) {
  const t = useTranslate()
  const surround = request.mode === 'surround'
  const title = surround
    ? t('ideSurroundCode.title', 'Surround With…')
    : t('ideUnwrapCode.title', 'Unwrap…')
  const [selected, setSelected] = useState(request.items[0]?.id ?? '')
  const input = useRef<HTMLInputElement>(null)
  const anchor = useRef({
    getBoundingClientRect: () => new DOMRect(request.anchor.x, request.anchor.y, 1, 1)
  })

  useEffect(() => {
    request.preview?.(selected || null)
  }, [request, selected])

  useEffect(() => () => request.preview?.(null), [request])

  function dismiss() {
    if (useCodeIntelligenceStore.getState().sourceCodeEditRequest === request) {
      useCodeIntelligenceStore.setState({ sourceCodeEditRequest: null })
    }
  }

  return (
    <Popover open onOpenChange={(open) => !open && dismiss()}>
      <PopoverAnchor virtualRef={anchor} />
      <PopoverContent
        tone="menu"
        align="start"
        collisionPadding={12}
        aria-label={title}
        className="w-64 max-w-[calc(100vw-1.5rem)]"
        onOpenAutoFocus={(event) => {
          event.preventDefault()
          input.current?.focus({ preventScroll: true })
        }}
        onCloseAutoFocus={(event) => event.preventDefault()}
        onEscapeKeyDown={(event) => {
          event.preventDefault()
          dismiss()
          request.restoreFocus()
        }}
      >
        <Command label={title} value={selected} onValueChange={setSelected}>
          <CommandInput
            ref={input}
            variant="menu"
            placeholder={
              surround
                ? t('ideSurroundCode.filter', 'Filter wrappers…')
                : t('ideUnwrapCode.filter', 'Filter branches…')
            }
            aria-label={title}
          />
          <CommandList>
            <CommandEmpty>
              {surround
                ? t('ideSurroundCode.noMatches', 'No matching wrappers.')
                : t('ideUnwrapCode.noMatches', 'No matching branches.')}
            </CommandEmpty>
            {request.items.map(({ id, label, detail }) => (
              <CommandItem
                key={id}
                value={id}
                keywords={detail ? [label, detail] : [label]}
                onSelect={() => {
                  dismiss()
                  if (!request.apply(id)) {
                    request.restoreFocus()
                    useCodeIntelligenceStore.getState().showStatusHint({
                      text: t(
                        'ideSourceCodeEdit.stale',
                        'The source selection changed. Open the editor action again.'
                      ),
                      viewId: request.viewId,
                      tone: 'warning'
                    })
                  }
                }}
              >
                <span className="min-w-0 truncate">{label}</span>
                {detail && (
                  <span className="ml-auto shrink-0 text-2xs text-muted-foreground">{detail}</span>
                )}
              </CommandItem>
            ))}
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  )
}
