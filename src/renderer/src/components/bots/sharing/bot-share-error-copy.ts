// @protected-copy scope=file
// A refused share in one line the owner can act on; an unknown failure keeps the generic line.
import { translate } from '@/i18n/i18n'
import {
  botShareErrorCode,
  botShareErrorCopy,
  type BotShareErrorCode
} from '../../../../../shared/bots/bot-share-errors'
import { botErrorMessage } from '../bot-presentation'

export { botShareErrorCode }

function copyFor(code: BotShareErrorCode): string {
  return botShareErrorCopy(code, translate)
}

export function botShareErrorMessage(cause: unknown): string {
  const code = botShareErrorCode(cause)
  return code ? copyFor(code) : botErrorMessage(cause)
}
