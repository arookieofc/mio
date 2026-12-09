import { describe, expect, it } from 'vitest'
import { readNativeChatCompactionReceipt } from './native-chat-compaction-receipt'

function claudeFrame(payload: unknown) {
  const head = JSON.stringify(payload)
  return {
    provider: 'claude',
    kind: 'message:system:compact_boundary',
    payload: { head, byteLength: head.length, digest: 'test', truncated: false }
  }
}

describe('readNativeChatCompactionReceipt', () => {
  it('reports only the counts and trigger Claude actually sent', () => {
    const receipt = readNativeChatCompactionReceipt({
      text: 'Context compacted',
      providerFrame: claudeFrame({
        type: 'system',
        subtype: 'compact_boundary',
        compact_metadata: { trigger: 'auto', pre_tokens: 39_559, post_tokens: 6_204 }
      })
    })

    expect(receipt).toEqual({
      summary: null,
      trigger: 'auto',
      beforeTokens: 39_559,
      afterTokens: 6_204,
      durationMs: null
    })
  })

  it('invents nothing when the host stored only the label', () => {
    expect(readNativeChatCompactionReceipt({ text: 'Context compacted' })).toEqual({
      summary: null,
      trigger: null,
      beforeTokens: null,
      afterTokens: null,
      durationMs: null
    })
  })

  it('keeps summary words the host wrote beyond the label, as its own fact', () => {
    const receipt = readNativeChatCompactionReceipt({
      text: 'Context compacted\nFolded 12 turns about the billing retry queue.'
    })

    expect(receipt.summary).toBe('Folded 12 turns about the billing retry queue.')
  })

  it('rejects an unverifiable or truncated payload rather than guessing', () => {
    const truncated = {
      provider: 'claude',
      kind: 'message:system:compact_boundary',
      payload: {
        head: '{"compact_metadata":{"trigger":"au',
        byteLength: 900,
        digest: 'x',
        truncated: true
      }
    }
    const hostile = claudeFrame({ compact_metadata: { trigger: 'auto', pre_tokens: -4 } })
    const nonInteger = claudeFrame({ compact_metadata: { post_tokens: 12.5 } })

    expect(
      readNativeChatCompactionReceipt({ text: 'Context compacted', providerFrame: truncated })
    ).toEqual({
      summary: null,
      trigger: null,
      beforeTokens: null,
      afterTokens: null,
      durationMs: null
    })
    expect(
      readNativeChatCompactionReceipt({ text: 'Context compacted', providerFrame: hostile })
    ).toMatchObject({ beforeTokens: null })
    expect(
      readNativeChatCompactionReceipt({ text: 'Context compacted', providerFrame: nonInteger })
    ).toMatchObject({ afterTokens: null })
  })
})
