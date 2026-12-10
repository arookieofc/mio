import { useCallback, useRef } from 'react'
import { useAppStore } from '@/store'
import {
  activateWorkbenchRailItem,
  activateWorkspacesRailItem,
  navigateFromRail
} from '@/components/app-rail/app-rail-navigation'

export function useSidebarWorkflowNavigation() {
  const buttonRef = useRef<HTMLButtonElement>(null)
  const backRef = useRef<HTMLButtonElement>(null)
  const open = useCallback(() => {
    navigateFromRail(() => {
      activateWorkbenchRailItem(useAppStore)
      requestAnimationFrame(() => backRef.current?.focus({ preventScroll: true }))
    })
  }, [])
  const back = useCallback(() => {
    activateWorkspacesRailItem(useAppStore)
    requestAnimationFrame(() => buttonRef.current?.focus({ preventScroll: true }))
  }, [])
  return { buttonRef, backRef, open, back }
}
