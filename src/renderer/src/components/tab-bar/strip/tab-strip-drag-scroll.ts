import { useCallback, useEffect, useRef } from 'react'
import { useLatestLayoutRefEffectAlways } from '@/hooks/useLatestRef'
import { useTabDragActive } from '../../tab-group/drag/tab-drag-context'

const TAB_STRIP_DRAG_SCROLL_INTERVAL_MS = 180

export function useTabStripDragScrollHandlers(
  scrollTabStrip: (direction: 'start' | 'end', behavior?: ScrollBehavior) => void,
  canScroll: { start: boolean; end: boolean }
): {
  isTabDragActive: boolean
  onDragScrollStartEnter: () => void
  onDragScrollEndEnter: () => void
  onDragScrollLeave: () => void
} {
  const isTabDragActive = useTabDragActive()
  const intervalRef = useRef<number | null>(null)
  const canScrollRef = useRef(canScroll)
  useLatestLayoutRefEffectAlways(canScrollRef, canScroll)

  const stopDragScroll = useCallback((): void => {
    if (intervalRef.current !== null) {
      window.clearTimeout(intervalRef.current)
      intervalRef.current = null
    }
  }, [])

  const startDragScroll = useCallback(
    (direction: 'start' | 'end'): void => {
      stopDragScroll()
      if (!isTabDragActive) {
        return
      }

      const canScrollInDirection = (): boolean =>
        direction === 'start' ? canScrollRef.current.start : canScrollRef.current.end

      if (!canScrollInDirection()) {
        return
      }

      const tick = (): void => {
        intervalRef.current = null
        if (!canScrollInDirection()) {
          stopDragScroll()
          return
        }
        scrollTabStrip(direction, 'auto')
        intervalRef.current = window.setTimeout(tick, TAB_STRIP_DRAG_SCROLL_INTERVAL_MS)
      }
      tick()
    },
    [isTabDragActive, scrollTabStrip, stopDragScroll]
  )

  useEffect(() => {
    if (!isTabDragActive) {
      stopDragScroll()
    }
  }, [isTabDragActive, stopDragScroll])

  useEffect(() => () => stopDragScroll(), [stopDragScroll])

  return {
    isTabDragActive,
    onDragScrollStartEnter: useCallback(() => startDragScroll('start'), [startDragScroll]),
    onDragScrollEndEnter: useCallback(() => startDragScroll('end'), [startDragScroll]),
    onDragScrollLeave: stopDragScroll
  }
}
