import { useLayoutEffect, useState, type RefObject } from 'react'

export function useToolDockWidth(ref: RefObject<HTMLElement | null>, side: 'left' | 'right') {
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
      const frame = shell.getBoundingClientRect()
      const main = center.getBoundingClientRect()
      const rail = dock.getBoundingClientRect()
      const available = Math.max(
        0,
        side === 'right'
          ? frame.right - main.left
          : frame.right - rail.left - Math.max(0, main.left - rail.right)
      )
      const overlaySpace = side === 'right' ? frame.width : frame.right - rail.left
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
  }, [ref, side])
  return widths
}
