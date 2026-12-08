import { expect, it } from 'vitest'
import {
  measurePastePayloadMetadata,
  measurePastePayloadMetadataWithYield
} from './paste-payload-metadata'

it('keeps CRLF and surrogate byte limits intact across yielded batches', async () => {
  const text = 'a\r\n🌊\ud800'
  let yields = 0
  const result = await measurePastePayloadMetadataWithYield(text, {
    stopAfterBytes: 8,
    yieldAfterCodeUnits: 1,
    yieldToEventLoop: async () => {
      yields += 1
    }
  })
  expect({ result, yields }).toEqual({
    result: {
      byteLength: 10,
      exceededLimit: true,
      hasControlSequences: false,
      lineEndingByteLength: 2,
      lineCount: 2
    },
    yields: 3
  })
  expect(measurePastePayloadMetadata(text, { stopAfterBytes: 8 })).toEqual(result)
})
