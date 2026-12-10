import { useCallback, useEffect, useRef, useState, type RefObject } from 'react'
import {
  cancelWorktreeSidebarAutoscroll,
  scrollWorktreeSidebarDragFrame,
  useWorktreeSidebarAutoscrollClock,
  useWorktreeSidebarAutoscrollLoop
} from './use-worktree-sidebar-autoscroll'
import { hasPointerBeenReleased } from './header-drag-pointer-release'
import { swallowNextClickOnDragHandle } from './header-drag-click-swallow'
import { measureProjectHeaderDragRects } from './sidebar-header-drag-geometry'
import type { HeaderPointerSession } from './header-pointer-session'
import {
  computeWorktreeSidebarHeaderDropPreview,
  type WorktreeSidebarHeaderDropPreview
} from './worktree-sidebar-header-drop-preview'

export function useHeaderPointerDrag<
  Session extends HeaderPointerSession,
  State extends { dropIndex: number | null; dropIndicatorY: number | null }
>({
  kind,
  getContainerRef,
  threshold,
  initialState,
  draggedIdKey,
  makeState,
  onCommit
}: {
  kind: 'repo' | 'project-group'
  getContainerRef: RefObject<() => HTMLElement | null>
  threshold: number
  initialState: State
  draggedIdKey: keyof State
  makeState: (session: Session, drop: WorktreeSidebarHeaderDropPreview | null) => State
  onCommit: (session: Session, dropIndex: number) => void
}): { state: State; armSession: (session: Session) => void } {
  const [state, setState] = useState(initialState)
  const [sessionArmed, setSessionArmed] = useState(false)
  const sessionRef = useRef<Session | null>(null)
  const dropIndexRef = useRef<number | null>(null)
  const autoscrollClock = useWorktreeSidebarAutoscrollClock()
  const clickSwallowTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null)

  const refreshHeaderRects = useCallback(() => {
    const container = getContainerRef.current()
    const session = sessionRef.current
    if (container && session) {
      session.headerRects = measureProjectHeaderDragRects(container, kind, session)
    }
  }, [getContainerRef, kind])

  const onMove = useCallback(
    (session: Session, pointerY: number) => {
      const container = getContainerRef.current()
      const drop = container
        ? computeWorktreeSidebarHeaderDropPreview({
            pointerY,
            containerTop: container.getBoundingClientRect().top,
            scrollTop: container.scrollTop,
            rects: session.headerRects,
            headerCount: session.sidebarHeaderIds.length,
            contentBottom: container.scrollHeight
          })
        : null
      dropIndexRef.current = drop?.dropIndex ?? null
      const next = makeState(session, drop)
      setState((previous) =>
        previous[draggedIdKey] === next[draggedIdKey] &&
        previous.dropIndex === next.dropIndex &&
        previous.dropIndicatorY === next.dropIndicatorY
          ? previous
          : next
      )
    },
    [draggedIdKey, getContainerRef, makeState]
  )

  const cancelAutoscroll = useCallback(() => {
    cancelWorktreeSidebarAutoscroll(autoscrollClock)
  }, [autoscrollClock])

  const endDrag = useCallback(
    (commit: boolean) => {
      cancelAutoscroll()
      const session = sessionRef.current
      if (!session) {
        setState(initialState)
        setSessionArmed(false)
        return
      }
      try {
        session.handleEl.releasePointerCapture(session.pointerId)
      } catch {}
      if (session.promoted) {
        clickSwallowTimeoutRef.current = swallowNextClickOnDragHandle(session.handleEl)
      }
      const dropIndex =
        commit && session.promoted && dropIndexRef.current !== null ? dropIndexRef.current : null
      dropIndexRef.current = null
      sessionRef.current = null
      setState(initialState)
      setSessionArmed(false)
      if (dropIndex !== null) {
        onCommit(session, dropIndex)
      }
    },
    [cancelAutoscroll, initialState, onCommit]
  )

  const runAutoscrollFrame = useCallback(
    (frameTime: number) => {
      const session = sessionRef.current
      const container = getContainerRef.current()
      if (!session?.promoted || !container) {
        cancelAutoscroll()
        return false
      }
      if (
        scrollWorktreeSidebarDragFrame(
          container,
          { clientX: kind === 'repo' ? 0 : undefined, clientY: session.latestPointerY },
          autoscrollClock,
          frameTime
        )
      ) {
        refreshHeaderRects()
      }
      onMove(session, session.latestPointerY)
      return true
    },
    [autoscrollClock, cancelAutoscroll, getContainerRef, kind, onMove, refreshHeaderRects]
  )

  const ensureAutoscroll = useWorktreeSidebarAutoscrollLoop(autoscrollClock, runAutoscrollFrame)

  useEffect(() => {
    if (!sessionArmed) {
      return
    }
    const onPointerMove = (event: PointerEvent): void => {
      const session = sessionRef.current
      if (!session || event.pointerId !== session.pointerId) {
        return
      }
      if (hasPointerBeenReleased(event)) {
        endDrag(false)
        return
      }
      session.latestPointerY = event.clientY
      if (!session.promoted) {
        const deltaX = event.clientX - session.startX
        const deltaY = event.clientY - session.startY
        if (deltaX * deltaX + deltaY * deltaY < threshold * threshold) {
          return
        }
        session.promoted = true
        if (session.handleEl.isConnected) {
          try {
            session.handleEl.setPointerCapture(session.pointerId)
          } catch {}
        }
        refreshHeaderRects()
        setState(makeState(session, null))
      }
      refreshHeaderRects()
      onMove(session, event.clientY)
      ensureAutoscroll()
    }
    const onPointerEnd = (event: PointerEvent): void => {
      const session = sessionRef.current
      if (session && event.pointerId === session.pointerId) {
        endDrag(event.type === 'pointerup')
      }
    }
    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') {
        endDrag(false)
      }
    }
    const onBlur = (): void => endDrag(false)

    window.addEventListener('pointermove', onPointerMove)
    window.addEventListener('pointerup', onPointerEnd)
    window.addEventListener('pointercancel', onPointerEnd)
    window.addEventListener('keydown', onKeyDown)
    window.addEventListener('blur', onBlur)
    return () => {
      window.removeEventListener('pointermove', onPointerMove)
      window.removeEventListener('pointerup', onPointerEnd)
      window.removeEventListener('pointercancel', onPointerEnd)
      window.removeEventListener('keydown', onKeyDown)
      window.removeEventListener('blur', onBlur)
      cancelAutoscroll()
      if (clickSwallowTimeoutRef.current !== null) {
        clearTimeout(clickSwallowTimeoutRef.current)
        clickSwallowTimeoutRef.current = null
      }
    }
  }, [
    cancelAutoscroll,
    endDrag,
    ensureAutoscroll,
    onMove,
    makeState,
    refreshHeaderRects,
    sessionArmed,
    threshold
  ])

  const armSession = useCallback((session: Session) => {
    sessionRef.current = session
    setSessionArmed(true)
  }, [])
  return { state, armSession }
}
