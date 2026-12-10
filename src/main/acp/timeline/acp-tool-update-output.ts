// Text extraction from an ACP tool-call update: joined content text, or the raw output's
// streams/JSON when the provider reports no content blocks.
import { z } from 'zod'
import { lazyZodSchema } from '../../../shared/schema/lazy-zod-schema'
import type { ToolCallUpdate } from '../generated/acp-protocol.generated'

const rawStreamsSchema = lazyZodSchema(() =>
  z.object({ stdout: z.string().optional(), stderr: z.string().optional() })
)
export const acpRawExitCodeSchema = lazyZodSchema(() =>
  z.looseObject({ exitCode: z.number().int().safe() })
)
export const acpCommandInputSchema = lazyZodSchema(() =>
  z.looseObject({ command: z.string().trim().min(1) })
)

export function acpToolOutputText(update: ToolCallUpdate): string | undefined {
  const text = update.content?.flatMap((block) =>
    block.type === 'content' && block.content.type === 'text' ? [block.content.text] : []
  )
  if (text?.length) {
    return text.join('\n')
  }
  if (update.rawOutput === undefined) {
    return undefined
  }
  if (typeof update.rawOutput === 'string') {
    return update.rawOutput
  }
  const streams = rawStreamsSchema.safeParse(update.rawOutput)
  if (streams.success && (streams.data.stdout !== undefined || streams.data.stderr !== undefined)) {
    return [streams.data.stdout, streams.data.stderr]
      .filter((value) => value !== undefined)
      .join('\n')
  }
  return JSON.stringify(update.rawOutput) ?? ''
}
