import type { RefObject } from 'react'
import { motionSafeScrollBehavior } from '@/hooks/theme/usePrefersReducedMotion'

export function jumpToReviewThread(
  listRef: RefObject<HTMLOListElement | null>,
  groupId: string
): boolean {
  const target = findReviewThreadElement(listRef.current, groupId)
  if (!target) {
    return false
  }
  target.scrollIntoView({ behavior: motionSafeScrollBehavior(), block: 'center' })
  target.focus({ preventScroll: true })
  return true
}

function findReviewThreadElement(scope: ParentNode | null, groupId: string): HTMLElement | null {
  if (!scope) {
    return null
  }
  for (const element of scope.querySelectorAll<HTMLElement>('[data-review-comment-group]')) {
    if (element.dataset.reviewCommentGroup === groupId) {
      return element
    }
  }
  return null
}
