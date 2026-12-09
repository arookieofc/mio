import type { ToolCallContent, ToolCallUpdate } from '../generated/acp-protocol.generated'

export function acpToolContentText(block: ToolCallContent | undefined): string | undefined {
  return block?.type === 'content' && block.content.type === 'text' ? block.content.text : undefined
}

export function withoutAcpToolText(
  content: ToolCallUpdate['content'],
  text?: string
): ToolCallUpdate['content'] {
  return content?.filter(
    (block) =>
      !(
        block.type === 'content' &&
        block.content.type === 'text' &&
        (text === undefined || block.content.text === text)
      )
  )
}

export function withAcpShellResult(
  update: ToolCallUpdate,
  rawOutput: { stdout: string; exitCode: number },
  echoedText: string
): ToolCallUpdate {
  return { ...update, rawOutput, content: withoutAcpToolText(update.content, echoedText) }
}
