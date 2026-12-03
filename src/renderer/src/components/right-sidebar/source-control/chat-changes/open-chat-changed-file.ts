import { createNativeChatFileHref } from '../../../../../../shared/native-chat/file-access/native-chat-href-routing'
import type { NativeChatFileLinkContext } from '@/components/native-chat/links/actions/native-chat-file-link-context'
import { resolveNativeChatFileLink } from '@/components/native-chat/links/actions/native-chat-file-link'
import { showFileLinkUnresolvedToast } from '@/components/native-chat/links/actions/native-chat-file-link-toasts'
import { nativeChatFileOpenDeps } from '@/components/native-chat/links/actions/native-chat-link-target-actions'
import { openDetectedFilePath } from '@/components/terminal-pane/links/files/terminal-file-open-routing'

/** Open a chat-changed file using the originating chat session's workspace, host, and pathBase context. */
export function openChatChangedFile(
  filePath: string,
  fileLinkContext: NativeChatFileLinkContext | null,
  options?: { openWithSystemDefault?: boolean }
): boolean {
  if (!fileLinkContext) {
    return false
  }
  const href = createNativeChatFileHref(filePath, 'literal')
  const target = resolveNativeChatFileLink(href, fileLinkContext)
  if (!target) {
    showFileLinkUnresolvedToast(filePath)
    return false
  }
  openDetectedFilePath(target.absolutePath, target.line, target.column, {
    ...nativeChatFileOpenDeps(target, fileLinkContext),
    openWithSystemDefault: options?.openWithSystemDefault === true
  })
  return true
}
