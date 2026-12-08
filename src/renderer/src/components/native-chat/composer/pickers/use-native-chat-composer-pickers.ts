import { useNativeChatComposerCommandPicker } from './use-native-chat-composer-command-picker'
import { useNativeChatComposerMentions } from '../../native-chat-composer-room'
import { useNativeChatWorkflowMentions } from '../workflows/use-native-chat-workflow-mentions'
import { useChatWorkflowSubmission } from '../workflows/use-chat-workflow-submission'
import type { NativeChatComposerNotice } from '../controls/native-chat-composer-notice'

export function useNativeChatComposerPickers(
  args: Parameters<typeof useNativeChatComposerCommandPicker>[0],
  scope: string,
  notices: readonly NativeChatComposerNotice[]
) {
  const { mode, room, agent, terminalTabId, draft, disabled, structuredTransport, caret } = args
  const workflowDisabled = Boolean(mode || room || structuredTransport?.sessionPending)
  const workflows = useNativeChatWorkflowMentions(
    !workflowDisabled && !disabled && draft.includes('@'),
    terminalTabId,
    structuredTransport
  )
  const workflowSend = useChatWorkflowSubmission(scope, terminalTabId, agent, structuredTransport)
  const { picker, mioCommands, sideChat } = useNativeChatComposerCommandPicker({
    ...args,
    workflows: workflows?.rows
  })
  const mentions = useNativeChatComposerMentions(room, draft, picker, {
    terminalTabId,
    structuredWorktreeId: structuredTransport?.worktreeId,
    caret,
    workflows,
    notices: workflowSend.notice ? [...notices, workflowSend.notice] : notices
  })
  return { picker, mioCommands, sideChat, mentions, workflowSend, workflowDisabled }
}
