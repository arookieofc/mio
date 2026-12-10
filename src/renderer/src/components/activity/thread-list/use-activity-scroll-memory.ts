import type React from 'react'
import { useCallback, useEffect, useRef } from 'react'

// Allow briefly undersized content to hydrate before restoring scroll; abandon stale offsets before later growth can yank the viewport.
const DEFERRED_SCROLL_RESTORE_WINDOW_MS = 3000

/** View-local scroll memory for virtualized thread lists without re-rendering on scroll. */
export function useActivityScrollMemory({
  scrollContainerRef,
  totalSize,
  scrollTopRef
}: {
  scrollContainerRef: React.RefObject<HTMLDivElement | null>
  totalSize: number
  scrollTopRef?: React.MutableRefObject<number>
}): (event: React.UIEvent<HTMLDivElement>) => void {
  const hasRestoredScrollRef = useRef(false)
  const restoreArmedAtRef = useRef<number | null>(null)

  const handleScroll = useCallback(
    (event: React.UIEvent<HTMLDivElement>) => {
      if (!scrollTopRef) {
        return
      }
      const scrollTop = event.currentTarget.scrollTop
      // A clamp-to-0 fired before the deferred restore must not wipe the saved offset.
      if (!hasRestoredScrollRef.current) {
        if (scrollTop === 0) {
          return
        }
        hasRestoredScrollRef.current = true
      }
      scrollTopRef.current = scrollTop
    },
    [scrollTopRef]
  )

  useEffect(() => {
    if (!scrollTopRef || hasRestoredScrollRef.current) {
      return
    }
    if (restoreArmedAtRef.current === null) {
      restoreArmedAtRef.current = Date.now()
    } else if (Date.now() - restoreArmedAtRef.current > DEFERRED_SCROLL_RESTORE_WINDOW_MS) {
      // Abandon offsets the shrunken list cannot hold before later growth can yank the viewport.
      hasRestoredScrollRef.current = true
      scrollTopRef.current = 0
      return
    }
    const scrollContainer = scrollContainerRef.current
    if (!scrollContainer) {
      return
    }
    // Use max scroll offset, not content height, or a taller viewport clamps to zero and consumes the restore.
    const maxScrollTop = Math.max(0, totalSize - scrollContainer.clientHeight)
    if (scrollTopRef.current > maxScrollTop) {
      return
    }
    scrollContainer.scrollTop = scrollTopRef.current
    hasRestoredScrollRef.current = true
  }, [scrollContainerRef, scrollTopRef, totalSize])

  return handleScroll
}
