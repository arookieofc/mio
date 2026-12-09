import type { NativeChatTextBlock } from '../../../../../../shared/native-chat/native-chat-types'
import { NATIVE_CHAT_NOTICE_COPY } from '../../../../../../shared/native-chat/transcript/notices/native-chat-notice'
import { isRecord } from '../../../../../../shared/validation/is-record'

export type NativeChatCompactionReceipt = {
  /** Words the host kept beyond the divider label; null when it stored only the label. */
  summary: string | null
  trigger: 'auto' | 'manual' | null
  /** Claude's compact_boundary metadata is the only provider payload known to report these. */
  beforeTokens: number | null
  afterTokens: number | null
  durationMs: number | null
}

const EMPTY_RECEIPT: NativeChatCompactionReceipt = {
  summary: null,
  trigger: null,
  beforeTokens: null,
  afterTokens: null,
  durationMs: null
}

const METADATA_KEYS = ['compact_metadata', 'compactMetadata'] as const

/** Only facts the host stored: never estimate a reduction or invent a trigger. */
export function readNativeChatCompactionReceipt(
  block: Pick<NativeChatTextBlock, 'text' | 'providerFrame'>
): NativeChatCompactionReceipt {
  const summary = block.text.trim()
  const detail =
    summary === NATIVE_CHAT_NOTICE_COPY.compaction
      ? ''
      : summary.startsWith(`${NATIVE_CHAT_NOTICE_COPY.compaction}\n`)
        ? summary.slice(NATIVE_CHAT_NOTICE_COPY.compaction.length).trim()
        : summary
  const metadata = readCompactMetadata(block.providerFrame?.payload.head)
  return {
    summary: detail || EMPTY_RECEIPT.summary,
    trigger:
      metadata?.trigger === 'manual' || metadata?.trigger === 'auto' ? metadata.trigger : null,
    beforeTokens: readTokenCount(metadata?.pre_tokens ?? metadata?.preTokens),
    afterTokens: readTokenCount(metadata?.post_tokens ?? metadata?.postTokens),
    durationMs: readTokenCount(metadata?.duration_ms ?? metadata?.durationMs)
  }
}

function readCompactMetadata(head: string | undefined): Record<string, unknown> | null {
  if (!head) {
    return null
  }
  let parsed: unknown
  try {
    parsed = JSON.parse(head)
  } catch {
    // A truncated head is not evidence of any field.
    return null
  }
  if (!isRecord(parsed)) {
    return null
  }
  for (const key of METADATA_KEYS) {
    const value = parsed[key]
    if (isRecord(value)) {
      return value
    }
  }
  return null
}

function readTokenCount(value: unknown): number | null {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0 ? value : null
}
