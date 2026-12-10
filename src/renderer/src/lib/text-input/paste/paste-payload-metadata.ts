import { yieldToEventLoop } from '../../../../../shared/concurrency/event-loop-yield'
import {
  getUtf8ByteLengthForCodePoint,
  readUtf8CodePointAt
} from '../../../../../shared/text/utf8-byte-limits'

export type PastePayloadMetadata = {
  byteLength: number
  exceededLimit: boolean
  hasControlSequences: boolean
  lineEndingByteLength: number
  lineCount: number
}

export const PASTE_PAYLOAD_METADATA_YIELD_CODE_UNITS = 256 * 1024

function scanPastePayloadMetadata(
  text: string,
  stopAfterBytes: number | undefined,
  result: PastePayloadMetadata,
  startIndex = 0,
  yieldAt = Infinity
): number | null {
  let { byteLength, hasControlSequences, lineEndingByteLength, lineCount } = result
  const byteLimit = Number.isFinite(stopAfterBytes) ? (stopAfterBytes ?? 0) : Infinity
  let previousWasCarriageReturn = text.charCodeAt(startIndex - 1) === 0x0d
  const endIndex = Number.isNaN(yieldAt)
    ? text.length
    : Math.min(text.length, Math.ceil(yieldAt) + 1)
  let index = startIndex
  for (; index < endIndex; index += 1) {
    const codePoint = readUtf8CodePointAt(text, index)
    byteLength += getUtf8ByteLengthForCodePoint(codePoint)
    hasControlSequences ||= isPasteControlSequenceCodePoint(codePoint)
    if (codePoint === 0x0d) {
      lineCount += 1
      lineEndingByteLength += 1
      previousWasCarriageReturn = true
    } else {
      if (codePoint === 0x0a) {
        lineEndingByteLength += 1
        if (!previousWasCarriageReturn) {
          lineCount += 1
        }
      }
      previousWasCarriageReturn = false
    }
    if (byteLength > byteLimit) {
      result.exceededLimit = true
      break
    }
    if (codePoint > 0xffff) {
      index += 1
    }
  }

  result.byteLength = byteLength
  result.hasControlSequences = hasControlSequences
  result.lineEndingByteLength = lineEndingByteLength
  result.lineCount = lineCount
  return !result.exceededLimit && index - 1 >= yieldAt ? index : null
}

export function measurePastePayloadMetadata(
  text: string,
  options: { stopAfterBytes?: number } = {}
): PastePayloadMetadata {
  const result = createPastePayloadMetadata(text)
  if (text) {
    scanPastePayloadMetadata(text, options.stopAfterBytes, result)
  }
  return result
}

export async function measurePastePayloadMetadataWithYield(
  text: string,
  options: {
    stopAfterBytes?: number
    yieldAfterCodeUnits?: number
    yieldToEventLoop?: () => Promise<void>
  } = {}
): Promise<PastePayloadMetadata> {
  if (!text) {
    return createPastePayloadMetadata(text)
  }

  const stopAfterBytes = options.stopAfterBytes
  const yieldAfterCodeUnits = Math.max(
    1,
    options.yieldAfterCodeUnits ?? PASTE_PAYLOAD_METADATA_YIELD_CODE_UNITS
  )
  const yieldBetweenBatches = options.yieldToEventLoop ?? yieldToEventLoop
  const result = createPastePayloadMetadata(text)
  let index = scanPastePayloadMetadata(text, stopAfterBytes, result, 0, yieldAfterCodeUnits)
  while (index !== null) {
    await yieldBetweenBatches()
    index = scanPastePayloadMetadata(
      text,
      stopAfterBytes,
      result,
      index,
      index - 1 + yieldAfterCodeUnits
    )
  }
  return result
}

function createPastePayloadMetadata(text: string): PastePayloadMetadata {
  return {
    byteLength: 0,
    exceededLimit: false,
    hasControlSequences: false,
    lineEndingByteLength: 0,
    lineCount: text ? 1 : 0
  }
}

function isPasteControlSequenceCodePoint(codePoint: number): boolean {
  return (
    codePoint <= 0x08 ||
    codePoint === 0x0b ||
    codePoint === 0x0c ||
    (codePoint >= 0x0e && codePoint <= 0x1f) ||
    codePoint === 0x7f
  )
}
