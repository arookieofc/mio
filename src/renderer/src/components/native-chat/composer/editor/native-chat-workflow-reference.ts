import { Node, type JSONContent } from '@tiptap/core'
import type { ExecutionHostId } from '../../../../../../shared/execution-host/execution-host'
import { promptLeafString } from './native-chat-prompt-document-text'

export type WorkflowMention = {
  workflowId: string
  pairingRevision?: number
  host: ExecutionHostId
  workspaceId: string
  requestId: string
  token: string
}
export const NativeChatWorkflowReference = Node.create({
  name: 'nativeChatWorkflowReference',
  inline: true,
  group: 'inline',
  atom: true,
  selectable: true,
  addAttributes: () => ({
    workflowId: { default: '' },
    host: { default: '' },
    pairingRevision: { default: null },
    workspaceId: { default: '' },
    requestId: { default: '' },
    token: { default: '' }
  }),
  renderText: ({ node }) => node.attrs.token,
  renderHTML: ({ node }) => [
    'span',
    {
      'data-workflow-mention': node.attrs.workflowId,
      class: 'rounded-md bg-accent px-1 text-accent-foreground'
    },
    node.attrs.token
  ]
})

export function hasWorkflowMention(document: JSONContent | undefined) {
  return (
    document?.content?.some((block) =>
      block.content?.some((node) => node.type === NativeChatWorkflowReference.name)
    ) === true
  )
}

export function workflowMentionSubmission(document: JSONContent | undefined) {
  const references: NonNullable<JSONContent['attrs']>[] = []
  let otherRecipient = false
  const text =
    document?.content
      ?.map((block) =>
        (block.content ?? [])
          .map((node) => {
            if (node.type === NativeChatWorkflowReference.name) {
              references.push(node.attrs ?? {})
              return ''
            }
            if (node.type === 'nativeChatBotMention' || node.type === 'nativeChatAgentReference') {
              otherRecipient = true
            }
            return promptLeafString(node.type, node.attrs, node.text)
          })
          .join('')
      )
      .join('\n') ?? ''
  return references.length ? { references, otherRecipient, text: text.trim() } : null
}
