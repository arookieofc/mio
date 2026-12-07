import { useLayoutEffect, type RefObject } from 'react'
import { scrollTopCache, setWithLRU } from './editor-view-state-cache'

export function useScrollTopPersistence(
  rootRef: RefObject<HTMLElement | null>,
  scrollCacheKey: string,
  contentVersion?: unknown
): void {
  useLayoutEffect(() => {
    const container = rootRef.current
    if (!container) {
      return
    }
    let throttleTimer: ReturnType<typeof setTimeout> | null = null
    const onScroll = (): void => {
      if (throttleTimer !== null) {
        clearTimeout(throttleTimer)
      }
      throttleTimer = setTimeout(() => {
        setWithLRU(scrollTopCache, scrollCacheKey, container.scrollTop)
        throttleTimer = null
      }, 150)
    }
    container.addEventListener('scroll', onScroll, { passive: true })
    return () => {
      if (container.scrollHeight > container.clientHeight || container.scrollTop > 0) {
        setWithLRU(scrollTopCache, scrollCacheKey, container.scrollTop)
      }
      if (throttleTimer !== null) {
        clearTimeout(throttleTimer)
      }
      container.removeEventListener('scroll', onScroll)
    }
  }, [rootRef, scrollCacheKey, contentVersion])
}

export function useScrollTopRestore(
  rootRef: RefObject<HTMLElement | null>,
  scrollCacheKey: string,
  contentVersion: unknown,
  restorePixels = true
): void {
  useLayoutEffect(() => {
    if (!restorePixels) {
      return
    }
    const container = rootRef.current
    const targetScrollTop = scrollTopCache.get(scrollCacheKey)
    if (!container || targetScrollTop === undefined) {
      return
    }
    let frameId = 0
    let attempts = 0
    const tryRestore = (): void => {
      const maxScrollTop = Math.max(0, container.scrollHeight - container.clientHeight)
      container.scrollTop = Math.min(targetScrollTop, maxScrollTop)
      if (Math.abs(container.scrollTop - targetScrollTop) <= 1 || maxScrollTop >= targetScrollTop) {
        return
      }
      attempts += 1
      if (attempts < 30) {
        frameId = window.requestAnimationFrame(tryRestore)
      }
    }
    tryRestore()
    return () => window.cancelAnimationFrame(frameId)
  }, [rootRef, scrollCacheKey, contentVersion, restorePixels])
}
