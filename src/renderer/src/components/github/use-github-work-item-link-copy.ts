import { useCallback, useRef, useState } from 'react'
import { toast } from 'sonner'
import type { GitHubWorkItem } from '../../../../shared/github/work-items/work-item-types'
import {
  clearGitHubLinkCopied,
  createGitHubLinkCopyState,
  markGitHubLinkCopied,
  resolveGitHubLinkCopyState
} from './github-link-copy-state'

export function useGitHubWorkItemLinkCopy(
  workItem: GitHubWorkItem | null,
  messages: { success: string; failure: string }
): {
  linkCopied: boolean
  setLinkCopyButtonRef: (node: HTMLButtonElement | null) => void
  handleCopyWorkItemLink: () => Promise<void>
} {
  const workItemId = workItem?.id
  const [linkCopyState, setLinkCopyState] = useState(() => createGitHubLinkCopyState(workItemId))
  const resolvedLinkCopyState = resolveGitHubLinkCopyState(linkCopyState, workItemId)
  if (resolvedLinkCopyState !== linkCopyState) {
    // Switching items must not paint a stale copied indicator from the previous item.
    setLinkCopyState(resolvedLinkCopyState)
  }
  const linkCopyMountedRef = useRef(false)
  const linkCopiedResetTimerRef = useRef<number | null>(null)
  const clearLinkCopiedResetTimer = useCallback((): void => {
    if (linkCopiedResetTimerRef.current === null) {
      return
    }
    window.clearTimeout(linkCopiedResetTimerRef.current)
    linkCopiedResetTimerRef.current = null
  }, [])
  const setLinkCopyButtonRef = useCallback(
    (node: HTMLButtonElement | null) => {
      linkCopyMountedRef.current = node !== null
      if (node === null) {
        clearLinkCopiedResetTimer()
      }
    },
    [clearLinkCopiedResetTimer]
  )

  const { success, failure } = messages
  const handleCopyWorkItemLink = useCallback(async (): Promise<void> => {
    if (!workItem) {
      return
    }
    try {
      // Electron IPC works when nested overlays lack browser clipboard focus/activation.
      await window.api.ui.writeClipboardText(workItem.url)
      if (!linkCopyMountedRef.current) {
        return
      }
      clearLinkCopiedResetTimer()
      const copiedWorkItemId = workItem.id
      setLinkCopyState(markGitHubLinkCopied(copiedWorkItemId))
      linkCopiedResetTimerRef.current = window.setTimeout(() => {
        linkCopiedResetTimerRef.current = null
        setLinkCopyState((current) => clearGitHubLinkCopied(current, copiedWorkItemId))
      }, 1500)
      toast.success(success)
    } catch {
      toast.error(failure)
    }
  }, [clearLinkCopiedResetTimer, failure, success, workItem])

  return {
    linkCopied: resolvedLinkCopyState.copied,
    setLinkCopyButtonRef,
    handleCopyWorkItemLink
  }
}
