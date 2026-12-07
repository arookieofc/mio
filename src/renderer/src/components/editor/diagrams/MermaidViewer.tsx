import React, { useCallback, useLayoutEffect, useRef } from 'react'
import { scrollTopCache } from '@/components/editor/model-lifetime/retention/editor-view-state-cache'
import { useScrollTopPersistence } from '@/components/editor/model-lifetime/retention/use-scroll-top-persistence'
import MermaidBlock from './MermaidBlock'
import { useMermaidDiagramExpand } from './use-mermaid-diagram-expand'
import { useDocumentDarkTheme } from '@/hooks/theme/use-document-dark-theme'

type MermaidViewerProps = {
  content: string
  scrollCacheKey: string
}

// Render full .mmd/.mermaid files directly as diagram source.
export default function MermaidViewer({
  content,
  scrollCacheKey
}: MermaidViewerProps): React.JSX.Element {
  const rootRef = useRef<HTMLDivElement>(null)
  const pendingScrollTopRef = useRef<number | undefined>(undefined)
  const renderCompleteRef = useRef(false)
  const restoreObserverRef = useRef<ResizeObserver | null>(null)
  const isDark = useDocumentDarkTheme()
  const expandDiagram = useMermaidDiagramExpand()
  const diagramSource = content.trim()

  const cancelPendingScroll = useCallback(() => {
    pendingScrollTopRef.current = undefined
    restoreObserverRef.current?.disconnect()
    restoreObserverRef.current = null
  }, [])
  const restorePendingScroll = useCallback(() => {
    const container = rootRef.current
    const targetScrollTop = pendingScrollTopRef.current
    if (!container || targetScrollTop === undefined || container.clientHeight === 0) {
      return
    }
    const maxScrollTop = Math.max(0, container.scrollHeight - container.clientHeight)
    if (!renderCompleteRef.current && maxScrollTop < targetScrollTop) {
      return
    }
    container.scrollTop = Math.min(targetScrollTop, maxScrollTop)
    cancelPendingScroll()
  }, [cancelPendingScroll])
  const onRenderComplete = useCallback(() => {
    renderCompleteRef.current = true
    restorePendingScroll()
  }, [restorePendingScroll])

  useScrollTopPersistence(rootRef, scrollCacheKey)

  useLayoutEffect(() => {
    const container = rootRef.current
    const targetScrollTop = scrollTopCache.get(scrollCacheKey)
    pendingScrollTopRef.current = targetScrollTop
    renderCompleteRef.current = false
    if (!container || targetScrollTop === undefined) {
      return
    }
    const observer =
      typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(restorePendingScroll)
    restoreObserverRef.current = observer
    observer?.observe(container)
    // User scrolling wins over a restore that is still waiting on render or layout.
    const userScrollEvents = ['wheel', 'pointerdown', 'touchstart', 'keydown'] as const
    userScrollEvents.forEach((type) =>
      container.addEventListener(type, cancelPendingScroll, { passive: true })
    )
    restorePendingScroll()
    return () => {
      observer?.disconnect()
      cancelPendingScroll()
      renderCompleteRef.current = false
      userScrollEvents.forEach((type) => container.removeEventListener(type, cancelPendingScroll))
    }
  }, [scrollCacheKey, diagramSource, restorePendingScroll, cancelPendingScroll])

  return (
    <div ref={rootRef} className="mermaid-viewer h-full min-h-0 overflow-auto scrollbar-editor">
      <div className="mermaid-viewer-canvas">
        <MermaidBlock
          content={diagramSource}
          isDark={isDark}
          onRenderComplete={onRenderComplete}
          onExpand={expandDiagram}
        />
      </div>
    </div>
  )
}
