// Translate shared roster phrases whole with shared English fallbacks to keep desktop/mobile wording aligned.

import { translate } from '@/i18n/i18n'
import type { Translate } from '@/i18n/use-translate'
import {
  NATIVE_CHAT_SUBAGENT_GROUP_COPY as COPY,
  type NativeChatSubagentGroupSay
} from '../../../../../shared/native-chat/transcript/subagents/native-chat-subagent-group-header'
import type { NativeChatSubagentState } from '../../../../../shared/native-chat/native-chat-types'

/** Pass the caller's `t`, which changes with the UI language and its catalogs, so memoized words follow them. */
export function sayNativeChatSubagentGroupWith(t: Translate): NativeChatSubagentGroupSay {
  return (id, values) => {
    const fallback = COPY[id]
    const key = id.startsWith('state') ? `state.${id.slice(5, 6).toLowerCase()}${id.slice(6)}` : id
    if (typeof fallback === 'string') {
      return fallback.includes('{{')
        ? t(`components.native-chat.subagents.${key}`, fallback, values)
        : t(`components.native-chat.subagents.${key}`, fallback)
    }
    return t(`components.native-chat.subagents.${key}`, fallback.other, {
      ...values,
      count: values?.count,
      defaultValue_one: fallback.one
    })
  }
}

export const sayNativeChatSubagentGroupTranslated = sayNativeChatSubagentGroupWith(translate)

/** A single subagent's state where it leads a line: "Completed · 7s". */
export function sayNativeChatSubagentStateHeading(state: NativeChatSubagentState): string {
  switch (state) {
    case 'completed':
      return translate('components.native-chat.subagents.stateHeading.completed', 'Completed')
    case 'working':
      return translate('components.native-chat.subagents.stateHeading.working', 'Working')
    case 'idle':
      return translate('components.native-chat.subagents.stateHeading.idle', 'Idle')
    case 'failed':
      return translate('components.native-chat.subagents.stateHeading.failed', 'Failed')
    case 'stopped':
      return translate('components.native-chat.subagents.stateHeading.stopped', 'Stopped')
    case 'unverifiable':
      return translate(
        'components.native-chat.subagents.stateHeading.unverifiable',
        'Status unavailable'
      )
  }
}
