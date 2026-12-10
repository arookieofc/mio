import { translate } from '@/i18n/i18n'
import { copyTextWithToast } from '@/components/clipboard/copy-text-with-toast'

export const copyRichMarkdownLink = (href: string): Promise<void> =>
  copyTextWithToast(
    href,
    translate('auto.components.editor.richMarkdownLinkClipboard.copiedLink', 'Copied link'),
    translate(
      'auto.components.editor.richMarkdownLinkClipboard.copyLinkFailed',
      'Failed to copy link'
    )
  )
