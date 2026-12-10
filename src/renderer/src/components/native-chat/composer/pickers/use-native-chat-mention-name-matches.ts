import { useMemo, useContext } from 'react'
import { nativeChatRoomNameMatches } from '../../../../../../shared/native-chat/input/native-chat-room-mentions'
import { NativeChatBotChatRoomContext } from '../../native-chat-room-context'
import type { NativeChatComposerRoom } from '../native-chat-composer-types'
/** While a pickable member's name matches, an `@` query may hold spaces (`@eng n`). */
export function useNativeChatMentionNameMatches(
  ownRoom: NativeChatComposerRoom | undefined,
  workflows?: NativeChatComposerRoom['mentions']
): ((query: string) => boolean) | undefined {
  const botChatRoom = useContext(NativeChatBotChatRoomContext)
  const mentions = (ownRoom ?? botChatRoom)?.mentions
  return useMemo(
    () =>
      mentions || workflows?.length
        ? (query: string) =>
            nativeChatRoomNameMatches([...(mentions ?? []), ...(workflows ?? [])], query)
        : undefined,
    [mentions, workflows]
  )
}
