import {
  isChatAttachmentStorePath,
  nativeChatTextAttachmentParts
} from '../../../../shared/native-chat/attachments/native-chat-text-attachment-references'

type HandoffMetadata = {
  prompt?: string | null
  reply?: string | null
  error?: string | null
  taskTitle?: string
  replyPreview?: string
  files?: readonly string[]
  omitted?: readonly string[]
}

export type CrewHandoff = {
  brief: { kind: 'prompt' | 'task'; text: string } | null
  result: { kind: 'result' | 'error' | 'preview'; text: string } | null
  files: string[]
  omitted: string[]
}

function uniqueEntries(entries: readonly string[]): string[] {
  return [...new Set(entries.map((entry) => entry.trim()).filter(Boolean))]
}

export function crewHandoffSummary({
  prompt,
  reply,
  error,
  taskTitle,
  replyPreview,
  files = [],
  omitted = []
}: HandoffMetadata): CrewHandoff | null {
  const brief = prompt?.trim()
    ? ({ kind: 'prompt', text: prompt.trim() } as const)
    : taskTitle?.trim()
      ? ({ kind: 'task', text: taskTitle.trim() } as const)
      : null
  const result = error?.trim()
    ? ({ kind: 'error', text: error.trim() } as const)
    : reply?.trim()
      ? ({ kind: 'result', text: reply.trim() } as const)
      : replyPreview?.trim()
        ? ({ kind: 'preview', text: replyPreview.trim() } as const)
        : null
  const attachments = [prompt, reply].flatMap((text) =>
    text
      ? nativeChatTextAttachmentParts(text, true, isChatAttachmentStorePath).flatMap(
          (part) => part.path ?? []
        )
      : []
  )
  const references = uniqueEntries([...files, ...attachments])
  const reportedOmissions = uniqueEntries(omitted)
  return brief || result || references.length || reportedOmissions.length
    ? { brief, result, files: references, omitted: reportedOmissions }
    : null
}
