import { cn } from '@/lib/class-names'
import { useTranslate } from '@/i18n/use-translate'
import {
  formatToolInput,
  truncateToolDetail
} from '../../../../../../shared/native-chat/tools/native-chat-tool-summary'
import { NativeChatToolDetailCopyButton } from './NativeChatToolDetailCopyButton'

/** The provider's own arguments, pretty-printed and bounded; the row keeps its short label. */
export function NativeChatToolInputDetail({ input }: { input: unknown }): React.JSX.Element | null {
  const t = useTranslate()
  const text = formatToolInput(input)
  if (text.trim() === '') {
    return null
  }
  return (
    <div className="space-y-1">
      <div className="flex items-center justify-between gap-2">
        <span className="font-sans text-2xs font-medium uppercase tracking-wide text-chat-foreground-faint">
          {t('components.native-chat.tool.input', 'Input')}
        </span>
        <NativeChatToolDetailCopyButton
          text={text}
          label={t('components.native-chat.tool.copyInput', 'Copy input')}
          successMessage={t('components.native-chat.tool.copiedInput', 'Input copied')}
          failureMessage={t(
            'components.native-chat.tool.copyFailed',
            "Couldn't copy to the clipboard."
          )}
        />
      </div>
      <pre
        data-native-chat-code-content
        className={cn(
          'max-h-64 overflow-auto whitespace-pre-wrap break-words rounded-lg border border-chat-code-border bg-chat-code-surface p-2 font-mono text-chat-code text-chat-foreground scrollbar-sleek'
        )}
      >
        {truncateToolDetail(text)}
      </pre>
    </div>
  )
}
