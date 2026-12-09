import { forceLayoutReflow } from '@/lib/overlay-interaction/force-layout-reflow'

export function createReviewStoryboardMotion(root: HTMLElement, cursor: HTMLElement) {
  let cancelled = false
  const timers: number[] = []

  return {
    isCancelled: () => cancelled,
    wait: (ms: number): Promise<void> =>
      new Promise((resolve) => {
        timers.push(window.setTimeout(() => resolve(), ms))
      }),
    moveCursor(anchor: HTMLElement, offsetX = 0, offsetY = 0): void {
      const rootRect = root.getBoundingClientRect()
      const anchorRect = anchor.getBoundingClientRect()
      cursor.style.transform = `translate(${anchorRect.left - rootRect.left + offsetX}px, ${anchorRect.top - rootRect.top + offsetY}px)`
    },
    resetCursor(): void {
      cursor.classList.remove('is-visible', 'is-clicking')
      cursor.style.transition = 'none'
      cursor.style.transform = 'translate(-30px, 220px)'
      forceLayoutReflow(cursor)
      cursor.style.transition = ''
    },
    cancel(): void {
      cancelled = true
      timers.forEach((timer) => window.clearTimeout(timer))
    }
  }
}
