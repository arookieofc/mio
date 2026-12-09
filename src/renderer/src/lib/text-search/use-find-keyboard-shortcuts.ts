import { useCallback, type KeyboardEvent } from 'react'

export function useFindKeyboardShortcuts(
  onClose: () => void,
  findNext: () => void,
  findPrevious: () => void
) {
  return useCallback(
    (event: KeyboardEvent): void => {
      event.stopPropagation()
      if (event.key === 'Escape') {
        onClose()
      } else if (event.key === 'Enter' && event.shiftKey) {
        findPrevious()
      } else if (event.key === 'Enter') {
        findNext()
      }
    },
    [onClose, findNext, findPrevious]
  )
}
