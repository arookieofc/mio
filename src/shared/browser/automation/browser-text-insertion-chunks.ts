import { iterateUtf8Chunks } from '../../text/utf8-byte-limits'

export const BROWSER_TEXT_INSERT_CHUNK_BYTES = 64 * 1024

export function* iterateBrowserTextInsertionChunks(
  text: string,
  maxChunkBytes = BROWSER_TEXT_INSERT_CHUNK_BYTES
): Generator<string> {
  yield* iterateUtf8Chunks(text, maxChunkBytes)
}
