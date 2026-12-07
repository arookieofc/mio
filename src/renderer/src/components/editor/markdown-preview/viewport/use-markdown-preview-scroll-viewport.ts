import {
  useScrollTopPersistence,
  useScrollTopRestore
} from '@/components/editor/model-lifetime/retention/use-scroll-top-persistence'
import type { MarkdownPreviewFoundation } from '../surface/use-markdown-preview-foundation'

export function useMarkdownPreviewScrollViewport({
  foundation,
  scrollCacheKey,
  restorePixels = true
}: {
  foundation: MarkdownPreviewFoundation
  restorePixels?: boolean
  scrollCacheKey: string
}): void {
  const { rootRef, renderedContent } = foundation
  useScrollTopPersistence(rootRef, scrollCacheKey)
  useScrollTopRestore(rootRef, scrollCacheKey, renderedContent, restorePixels)
}
