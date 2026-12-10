import { useEffect } from 'react'

export const CLOSE_ALL_CONTEXT_MENUS_EVENT = 'mio-close-all-context-menus'

type ContextMenuOpenChange = (open: boolean) => void

export function useCloseAllContextMenus(onOpenChange: ContextMenuOpenChange, active = true): void {
  useEffect(() => {
    if (!active) {
      return
    }
    const close = (): void => onOpenChange(false)
    window.addEventListener(CLOSE_ALL_CONTEXT_MENUS_EVENT, close)
    return () => window.removeEventListener(CLOSE_ALL_CONTEXT_MENUS_EVENT, close)
  }, [active, onOpenChange])
}

// Webview clicks bypass renderer pointerdown, so window blur catches what Radix cannot see.
export function useDismissContextMenuOnBlur(
  onOpenChange: ContextMenuOpenChange,
  open: boolean
): void {
  useEffect(() => {
    if (!open) {
      return
    }
    const close = (): void => onOpenChange(false)
    window.addEventListener('blur', close)
    return () => window.removeEventListener('blur', close)
  }, [onOpenChange, open])
}
