import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { useTranslate } from '@/i18n/use-translate'
import { NATIVE_CHAT_NOTICE_COPY } from '../../../../../../shared/native-chat/transcript/notices/native-chat-notice'
import { NativeChatCodeBlock } from '../../markdown/code/NativeChatCodeBlock'
import { NativeChatMarkdown } from '../../markdown/NativeChatMarkdown'
import { NativeChatPlanRevisionDraft } from '../../tools/tasks/NativeChatPlanRevisionDraft'

/** Renders a model plan notice alongside the read-only revision suggestion draft. */
export function NativeChatPlanNoticeCard({
  text,
  messageId
}: {
  text: string
  messageId?: string
}): React.JSX.Element {
  const t = useTranslate()

  return (
    <Card className="gap-3 py-3 shadow-xs">
      <CardHeader className="px-4">
        <CardTitle className="text-sm">
          {t('components.native-chat.notices.plan', NATIVE_CHAT_NOTICE_COPY.plan)}
        </CardTitle>
      </CardHeader>
      <CardContent className="px-4 text-sm leading-relaxed text-foreground">
        <NativeChatMarkdown
          rowKey={messageId === undefined ? undefined : `plan:${messageId}`}
          content={text}
          variant="document"
          renderCodeBlock={NativeChatCodeBlock}
          className="text-sm text-chat-foreground"
          linkifyFilePaths
        />
        <NativeChatPlanRevisionDraft planText={text} />
      </CardContent>
    </Card>
  )
}
