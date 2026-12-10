import { useCallback } from 'react'
import { useTranslate } from '@/i18n/use-translate'
import { useNativeChatViewState } from '../../pane/ownership/native-chat-view-memory'
import type { AgentType } from '../../../../../../shared/agent-status/contracts/agent-status-types'
import {
  readNativeChatComposerDraft,
  clearNativeChatComposerDraftIfUnchanged
} from '../../drafts/native-chat-composer-draft-store'
import { resolveNativeChatPastedText } from '../../paste/native-chat-composer-pasted-text-references'
import { workflowMentionSubmission } from '../editor/native-chat-workflow-reference'
import { chatWorkflowWorkspace } from './native-chat-workflow-workspace'
import type { NativeChatStructuredComposerTransport } from '../submit/native-chat-structured-composer-transport'
import type { NativeChatComposerNotice } from '../controls/native-chat-composer-notice'
import { nativeChatNoticeFromError } from '../controls/native-chat-composer-notice'
import { sameNativeChatComposerDraftDocument } from '../../drafts/native-chat-composer-draft-comparison'
import { openWorkflowRun } from '../../../workbench/open-workflow-run'

function loadWorkflowSubmission() {
  return import('./submit-native-chat-workflow')
}

const inFlight = new Set<string>()
export function useChatWorkflowSubmission(
  scope: string,
  tabId: string,
  agent: AgentType,
  session?: NativeChatStructuredComposerTransport
) {
  const t = useTranslate()
  const [notice, setNotice] = useNativeChatViewState<NativeChatComposerNotice | null>(
    `workflow:${scope}`,
    null
  )
  const consume = useCallback(
    (draft: string, blocked: boolean, images: boolean) => {
      if (!draft.includes('@')) {
        return false
      }
      const submitted = readNativeChatComposerDraft(scope)
      const selected = workflowMentionSubmission(submitted.document)
      if (!selected) {
        return false
      }
      const refuse = (text: string) => {
        setNotice({ key: 'workflow', kind: 'error', text, onDismiss: () => setNotice(null) })
        return true
      }
      if (blocked || selected.otherRecipient || images || selected.references.length !== 1) {
        return refuse(
          t(
            'components.native-chat.workflow.single',
            'Send one workflow with a text instruction in a regular chat.'
          )
        )
      }
      const ref = selected.references[0]
      const workspace = chatWorkflowWorkspace(tabId, session)
      if (
        !workspace ||
        !ref?.requestId ||
        !ref.workflowId ||
        workspace.host !== ref.host ||
        workspace.pairingRevision !== (ref.pairingRevision ?? undefined) ||
        workspace.workspaceId !== ref.workspaceId ||
        draft !== submitted.text
      ) {
        return refuse(
          t(
            'components.native-chat.workflow.reselect',
            'Select the workflow again in its workspace.'
          )
        )
      }
      const prompt = resolveNativeChatPastedText(scope, selected.text).trim()
      if (!prompt) {
        return refuse(
          t('components.native-chat.workflow.instructions', 'Add an instruction for the workflow.')
        )
      }
      if (inFlight.has(ref.requestId)) {
        return true
      }
      inFlight.add(ref.requestId)
      setNotice({
        key: 'workflow',
        kind: 'host',
        tone: 'muted',
        text: t('components.native-chat.workflow.starting', 'Starting workflow…')
      })
      void loadWorkflowSubmission()
        .then(({ submitChatWorkflow }) =>
          submitChatWorkflow(workspace, ref.workflowId, ref.requestId, prompt, agent)
        )
        .then((run) => {
          if (
            sameNativeChatComposerDraftDocument(
              readNativeChatComposerDraft(scope).document,
              submitted.document
            )
          ) {
            clearNativeChatComposerDraftIfUnchanged(scope, submitted)
          }
          setNotice({
            key: 'workflow',
            kind: 'host',
            tone: 'muted',
            text: t('components.native-chat.workflow.started', 'Workflow started: {{name}}', {
              name: ref.token
            }),
            action: {
              label: t('components.native-chat.workflow.open', 'View run'),
              onClick: () => openWorkflowRun(workspace.host, run)
            },
            onDismiss: () => setNotice(null)
          })
        })
        .catch((error) =>
          setNotice({
            key: 'workflow',
            kind: 'error',
            onDismiss: () => setNotice(null),
            ...nativeChatNoticeFromError(
              error,
              t('components.native-chat.workflow.failed', 'Could not start the workflow.')
            )
          })
        )
        .finally(() => inFlight.delete(ref.requestId))
      return true
    },
    [scope, tabId, agent, session, setNotice, t]
  )
  return { notice, consume }
}
