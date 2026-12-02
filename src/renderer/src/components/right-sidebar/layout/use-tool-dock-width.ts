import { useLayoutEffect, useState, type RefObject } from 'react'

export function useToolDockWidth(ref: RefObject<HTMLElement | null>) {
  const [widths, setWidths] = useState<{ available: number | null; overlaySpace: number | null }>({
    available: null,
    overlaySpace: null
  })
  useLayoutEffect(() => {
    const dock = ref.current
    const shell = dock?.closest('[data-tool-workspace]')
    const center = shell?.querySelector('[data-workspace-shell-content]')
    if (!dock || !shell || !center) {
      return
    }
    const measure = () => {
      const available = center.getBoundingClientRect().width + dock.getBoundingClientRect().width
      const overlaySpace =
        dock.dataset.toolDock === 'left' ? available : shell.getBoundingClientRect().width
      setWidths((previous) =>
        previous.available === available && previous.overlaySpace === overlaySpace
          ? previous
          : { available, overlaySpace }
      )
    }
    measure()
    const observer = new ResizeObserver(measure)
    observer.observe(shell)
    observer.observe(center)
    observer.observe(dock)
    return () => observer.disconnect()
  }, [ref])
  return widths
}
