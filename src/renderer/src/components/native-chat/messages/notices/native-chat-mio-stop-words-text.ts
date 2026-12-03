import { translate } from '@/i18n/i18n'
import {
  NATIVE_CHAT_MIO_STOP_COPY as COPY,
  type NativeChatMioStopCopyId,
  type NativeChatMioStopSay
} from '../../../../../../shared/native-chat/transcript/continuation/native-chat-mio-stop-words'

const PIECES: Record<NativeChatMioStopCopyId, (machine: string | undefined) => string> = {
  update: (machine) =>
    translate('components.native-chat.notices.mioStopUpdate', COPY.update, { machine }),
  quit: (machine) =>
    translate('components.native-chat.notices.mioStopQuit', COPY.quit, { machine }),
  crash: (machine) =>
    translate('components.native-chat.notices.mioStopCrash', COPY.crash, { machine }),
  remote: (machine) =>
    translate('components.native-chat.notices.mioStopRemote', COPY.remote, { machine }),
  canContinue: () =>
    translate('components.native-chat.notices.mioStopCanContinue', COPY.canContinue),
  unnamedServer: () =>
    translate('components.native-chat.notices.mioStopUnnamedServer', COPY.unnamedServer)
}

export const sayNativeChatMioStopTranslated: NativeChatMioStopSay = (id, machine) =>
  PIECES[id](machine)
