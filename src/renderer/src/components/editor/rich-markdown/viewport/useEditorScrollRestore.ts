import type { RefObject } from 'react'
import type { Editor } from '@tiptap/react'
import {
  useScrollTopPersistence,
  useScrollTopRestore
} from '@/components/editor/model-lifetime/retention/use-scroll-top-persistence'

export function useEditorScrollRestore(
  scrollContainerRef: RefObject<HTMLDivElement | null>,
  scrollCacheKey: string,
  editor: Editor | null
): void {
  useScrollTopPersistence(scrollContainerRef, scrollCacheKey)
  useScrollTopRestore(scrollContainerRef, scrollCacheKey, editor)
}
