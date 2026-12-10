import { useCallback, useRef, useState } from 'react'

export function useClipboardCopyFeedbackState(feedbackMs = 1500) {
  const [copied, setCopied] = useState(false)
  const copiedResetTimerRef = useRef<number | null>(null)
  const isMountedRef = useRef(false)

  const clearCopiedResetTimer = useCallback((): void => {
    if (copiedResetTimerRef.current !== null) {
      window.clearTimeout(copiedResetTimerRef.current)
      copiedResetTimerRef.current = null
    }
  }, [])

  const setCopyButtonRef = useCallback(
    (node: HTMLElement | null): void => {
      isMountedRef.current = node !== null
      if (node === null) {
        clearCopiedResetTimer()
      }
    },
    [clearCopiedResetTimer]
  )

  const showCopied = useCallback((): void => {
    if (!isMountedRef.current) {
      return
    }
    clearCopiedResetTimer()
    setCopied(true)
    copiedResetTimerRef.current = window.setTimeout(() => {
      copiedResetTimerRef.current = null
      setCopied(false)
    }, feedbackMs)
  }, [clearCopiedResetTimer, feedbackMs])

  return { copied, isMountedRef, setCopyButtonRef, showCopied }
}
