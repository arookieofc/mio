import { Copy } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { TextTooltip } from '@/components/ui/tooltip'
import { copyTextWithToast } from '@/components/clipboard/copy-text-with-toast'

/** Toast only after the clipboard write resolves, so a failed copy never claims success. */
export function NativeChatToolDetailCopyButton({
  text,
  label,
  successMessage,
  failureMessage
}: {
  text: string
  label: string
  successMessage: string
  failureMessage: string
}): React.JSX.Element {
  return (
    <TextTooltip text={label}>
      <Button
        type="button"
        variant="chat-tool"
        size="icon-xs"
        aria-label={label}
        onClick={() => void copyTextWithToast(text, successMessage, failureMessage)}
      >
        <Copy className="size-3" aria-hidden />
      </Button>
    </TextTooltip>
  )
}
