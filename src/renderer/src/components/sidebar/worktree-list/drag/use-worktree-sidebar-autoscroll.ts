import { useCallback, useRef, type RefObject } from 'react'
import {
  requestVirtualizedScrollAnchorRecord,
  supersedeVirtualizedScrollAnchorRestore
} from '@/lib/list-interaction/virtualized-scrolling/requestVirtualizedScrollAnchorRecord'
import { getWorktreeSidebarDragAutoscroll } from './worktree-sidebar-drag-autoscroll'

type AutoscrollClock = { frameId: number | null; lastFrameTime: number | null }

export function useWorktreeSidebarAutoscrollClock(): RefObject<AutoscrollClock> {
  return useRef({ frameId: null, lastFrameTime: null })
}

export function cancelWorktreeSidebarAutoscroll({ current }: RefObject<AutoscrollClock>): void {
  if (current.frameId !== null) {
    window.cancelAnimationFrame(current.frameId)
    current.frameId = null
  }
  current.lastFrameTime = null
}

export function useWorktreeSidebarAutoscrollLoop(
  clock: RefObject<AutoscrollClock>,
  advance: (frameTime: number) => boolean
): () => void {
  return useCallback(() => startAutoscroll(clock, advance), [advance, clock])
}

function startAutoscroll(
  { current: clock }: RefObject<AutoscrollClock>,
  advance: (frameTime: number) => boolean
): void {
  if (clock.frameId !== null) {
    return
  }
  function frame(frameTime: number): void {
    clock.frameId = null
    if (advance(frameTime)) {
      clock.frameId = window.requestAnimationFrame(frame)
    }
  }
  clock.lastFrameTime = null
  clock.frameId = window.requestAnimationFrame(frame)
}

export function scrollWorktreeSidebarDragFrame(
  container: HTMLElement,
  point: { clientX?: number; clientY: number },
  clock: RefObject<AutoscrollClock>,
  frameTime: number,
  markScrollMovement?: () => void
): boolean {
  const elapsedMs = frameTime - (clock.current.lastFrameTime ?? frameTime)
  clock.current.lastFrameTime = frameTime
  const containerRect = container.getBoundingClientRect()
  const autoscroll = getWorktreeSidebarDragAutoscroll({
    point: { clientX: point.clientX ?? containerRect.left, clientY: point.clientY },
    containerRect,
    scrollTop: container.scrollTop,
    scrollHeight: container.scrollHeight,
    clientHeight: container.clientHeight,
    elapsedMs
  })
  if (!autoscroll) {
    return false
  }
  markScrollMovement?.()
  supersedeVirtualizedScrollAnchorRestore(container, autoscroll.scrollTop)
  container.scrollTop = autoscroll.scrollTop
  requestVirtualizedScrollAnchorRecord(container)
  return true
}
