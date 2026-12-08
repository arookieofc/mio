import { useCallback, type Dispatch, type SetStateAction } from 'react'
import {
  emitNativeChatMessageSent,
  emitNativeChatPickerItemAccepted
} from '@/components/native-chat/telemetry/native-chat-telemetry'
import {
  sendNativeChatMessage,
  sendNativeChatTypedCommand
} from '../../session/terminal/send/native-chat-runtime-send'
import { nativeChatComposerTargetIsRemote } from '../submit/native-chat-composer-target'
import type { NativeChatPtyCommandSendOptions } from '../submit/use-native-chat-pty-composer-send'
import type { NativeChatPickerItem } from '../../../../../../shared/native-chat/input/composer/native-chat-picker-items'
import { answerNativeChatCommandInComposer } from '../../session/options/terminal/use-native-chat-local-command-answer'

export function useNativeChatPickerCommandDispatch(
  args: NativeChatPtyCommandSendOptions & {
    setActiveSuggestion: Dispatch<SetStateAction<number>>
  }
): (command: Extract<NativeChatPickerItem, { kind: 'command' }>) => void {
  const {
    agent,
    disabled,
    isDispatchingSessionOption,
    resolveTarget,
    onSlashCommand,
    onCommandSent,
    answerCommandLocally,
    onSubmitted,
    sessionOptionsSurface,
    trackPendingSend,
    setDraft,
    setCaret,
    setActiveSuggestion,
    clearSkillOrigin,
    clearImageAttachments,
    setNotice
  } = args
  return useCallback(
    (command) => {
      const text = `/${command.name}`
      const target = resolveTarget()
      if (!target || disabled || isDispatchingSessionOption) {
        return
      }
      if (
        answerNativeChatCommandInComposer({
          draft: text,
          answerCommandLocally,
          sessionOptionsSurface,
          onSlashCommand,
          onSubmitted,
          setDraft,
          setCaret,
          clearSkillOrigin,
          setNotice
        })
      ) {
        emitNativeChatPickerItemAccepted({ agent, itemKind: 'command' })
        setActiveSuggestion(0)
        return
      }
      const delivery =
        agent === 'codex'
          ? sendNativeChatTypedCommand(target.ptyId, text)
          : sendNativeChatMessage(target.ptyId, text)
      trackPendingSend(delivery)
      emitNativeChatPickerItemAccepted({ agent, itemKind: 'command' })
      // Match typed-command composer cleanup; stale attachments must not ride the next prompt.
      onSlashCommand?.(text)
      sessionOptionsSurface?.recordOutgoingCommand(text)
      onCommandSent?.(text, delivery)
      emitNativeChatMessageSent({
        agent,
        runtime: nativeChatComposerTargetIsRemote(target.ptyId) ? 'remote' : 'local'
      })
      onSubmitted?.()
      setDraft('')
      setCaret(0)
      setActiveSuggestion(0)
      clearSkillOrigin()
      clearImageAttachments()
      setNotice(null)
    },
    [
      agent,
      answerCommandLocally,
      clearImageAttachments,
      clearSkillOrigin,
      disabled,
      isDispatchingSessionOption,
      onCommandSent,
      onSlashCommand,
      onSubmitted,
      resolveTarget,
      sessionOptionsSurface,
      setActiveSuggestion,
      setCaret,
      setDraft,
      setNotice,
      trackPendingSend
    ]
  )
}
