import React from 'react'
import { flushSync } from 'react-dom'
import { createRoot } from 'react-dom/client'
import { TextTooltipContent, Tooltip, TooltipProvider, TooltipTrigger } from './tooltip'

const TOOLTIP_ATTRIBUTE = 'data-orca-text-tooltip'
const TRIGGER_ATTRIBUTES = ['aria-describedby', 'data-state'] as const
const TRIGGER_EVENTS = [
  ['onPointerMove', 'pointermove'],
  ['onPointerLeave', 'pointerleave'],
  ['onPointerDown', 'pointerdown'],
  ['onFocus', 'focus'],
  ['onBlur', 'blur'],
  ['onClick', 'click']
] as const

type ActiveTooltip = {
  id: number
  anchor: HTMLElement
  text: string
}

type ActiveTooltipUpdate = (tooltip: ActiveTooltip | null) => void

const DomTooltipAnchor = React.forwardRef<
  HTMLElement,
  React.ComponentPropsWithoutRef<'button'> & { anchor: HTMLElement }
>(function DomTooltipAnchor({ anchor, ...triggerProps }, ref) {
  React.useImperativeHandle(ref, () => anchor, [anchor])
  React.useLayoutEffect(() => {
    const previousAttributes = new Map<string, string | null>()
    for (const name of TRIGGER_ATTRIBUTES) {
      previousAttributes.set(name, anchor.getAttribute(name))
      const value = triggerProps[name]
      if (value === undefined) {
        anchor.removeAttribute(name)
      } else {
        anchor.setAttribute(name, String(value))
      }
    }
    const eventCleanups: (() => void)[] = []
    for (const [propName, eventName] of TRIGGER_EVENTS) {
      const handler: unknown = triggerProps[propName]
      if (typeof handler !== 'function') {
        continue
      }
      const listener = (event: Event): void => handler(event)
      anchor.addEventListener(eventName, listener)
      eventCleanups.push(() => anchor.removeEventListener(eventName, listener))
    }
    return () => {
      for (const cleanup of eventCleanups) {
        cleanup()
      }
      for (const [name, value] of previousAttributes) {
        if (value === null) {
          anchor.removeAttribute(name)
        } else {
          anchor.setAttribute(name, value)
        }
      }
    }
  })
  return null
})

function tooltipAnchor(event: Event, document: Document): HTMLElement | null {
  const view = document.defaultView
  if (!view || !(event.target instanceof view.Element)) {
    return null
  }
  const anchor = event.target.closest(`[${TOOLTIP_ATTRIBUTE}]`)
  return anchor instanceof view.HTMLElement ? anchor : null
}

function createTooltipManager(document: Document) {
  let activeAnchor: HTMLElement | null = null
  let updateActive: ActiveTooltipUpdate | null = null
  let renderedActive: ActiveTooltip | null = null
  let nextId = 0

  function DomTooltipManager(): React.JSX.Element | null {
    const [active, setActive] = React.useState<ActiveTooltip | null>(renderedActive)
    React.useLayoutEffect(() => {
      updateActive = setActive
      return () => {
        updateActive = null
      }
    }, [])
    if (!active) {
      return null
    }
    return (
      <Tooltip key={active.id}>
        <TooltipTrigger asChild>
          <DomTooltipAnchor anchor={active.anchor} />
        </TooltipTrigger>
        <TextTooltipContent>{active.text}</TextTooltipContent>
      </Tooltip>
    )
  }

  createRoot(document.createElement('div')).render(
    <TooltipProvider>
      <DomTooltipManager />
    </TooltipProvider>
  )

  const show = (anchor: HTMLElement): void => {
    if (anchor === activeAnchor) {
      return
    }
    const text = anchor.getAttribute(TOOLTIP_ATTRIBUTE)
    if (!text) {
      return
    }
    activeAnchor = anchor
    const id = ++nextId
    renderedActive = { id, anchor, text }
    flushSync(() => updateActive?.(renderedActive))
  }
  const onTrigger = (event: Event): void => {
    const anchor = tooltipAnchor(event, document)
    if (anchor) {
      show(anchor)
    }
  }
  document.addEventListener('pointermove', onTrigger, { capture: true, passive: true })
  document.addEventListener('focus', onTrigger, true)

  return {
    clear(anchor: HTMLElement): void {
      if (anchor !== activeAnchor) {
        return
      }
      activeAnchor = null
      renderedActive = null
      updateActive?.(null)
    }
  }
}

const tooltipManagers = new WeakMap<Document, ReturnType<typeof createTooltipManager>>()

export function attachTextTooltip(anchor: HTMLElement, text: string): () => void {
  const previousText = anchor.getAttribute(TOOLTIP_ATTRIBUTE)
  anchor.setAttribute(TOOLTIP_ATTRIBUTE, text)
  const document = anchor.ownerDocument
  let manager = tooltipManagers.get(document)
  if (!manager) {
    manager = createTooltipManager(document)
    tooltipManagers.set(document, manager)
  }
  let attached = true
  return () => {
    if (!attached) {
      return
    }
    attached = false
    manager.clear(anchor)
    if (previousText === null) {
      anchor.removeAttribute(TOOLTIP_ATTRIBUTE)
    } else {
      anchor.setAttribute(TOOLTIP_ATTRIBUTE, previousText)
    }
  }
}
