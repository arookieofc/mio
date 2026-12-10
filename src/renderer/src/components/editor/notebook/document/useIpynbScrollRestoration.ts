import { useLayoutEffect, type RefObject } from 'react'
import { scrollTopCache } from '@/components/editor/model-lifetime/retention/editor-view-state-cache'
import { useScrollTopPersistence } from '@/components/editor/model-lifetime/retention/use-scroll-top-persistence'

export function useIpynbScrollRestoration(
  rootRef: RefObject<HTMLDivElement | null>,
  scrollCacheKey: string,
  contentReady: boolean
): void {
  useScrollTopPersistence(rootRef, scrollCacheKey, contentReady)

  useLayoutEffect(() => {
    const container = rootRef.current
    const targetScrollTop = scrollTopCache.get(scrollCacheKey)
    if (container && targetScrollTop !== undefined) {
      container.scrollTop = targetScrollTop
    }
  }, [rootRef, scrollCacheKey, contentReady])
}
