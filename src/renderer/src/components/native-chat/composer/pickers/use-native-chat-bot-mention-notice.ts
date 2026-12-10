import { useMemo } from 'react'
import { useTranslate } from '@/i18n/use-translate'
import type { NativeChatComposerNotice } from '../controls/native-chat-composer-notice'
import type { useBotChatPillChecks } from '../../native-chat-mention-chats'
export function useNativeChatBotMentionNotice(chosen: ReturnType<typeof useBotChatPillChecks>) {
  const t = useTranslate()
  return useMemo((): NativeChatComposerNotice | null => {
    const held = chosen.held
    if (!held || held.pick.state !== 'unavailable') {
      return null
    }
    const { retry } = held.pick
    return {
      key: 'bot-chat-unavailable',
      kind: 'error',
      text: typeof held.pick.why === 'string' ? held.pick.why : '',
      content: held.pick.why,
      action: retry
        ? { label: t('components.native-chat.composer.retryChats', 'Retry'), onClick: retry }
        : {
            label: t('components.native-chat.composer.chooseChat', 'Choose chat'),
            onClick: () => chosen.chooser.open(held.index)
          }
    }
  }, [chosen, t])
}
