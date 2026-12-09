import { describe, expect, it } from 'vitest'
import { summarizeNativeChatReasoning } from './native-chat-reasoning-summary-model'

describe('summarizeNativeChatReasoning', () => {
  it('collects ATX headings in document order with their level and strips inline markup', () => {
    const summary = summarizeNativeChatReasoning(
      [
        'Intro paragraph.',
        '',
        '## Check the **webhook** retries',
        '',
        'Some reasoning.',
        '',
        '### [Ledger](https://example.com/ledger) index',
        '',
        '1. Read the logs',
        '2. Compare timestamps'
      ].join('\n')
    )

    expect(summary.headings).toEqual([
      { headingIndex: 0, level: 2, text: 'Check the webhook retries' },
      { headingIndex: 1, level: 3, text: 'Ledger index' }
    ])
    expect(summary.numberedSteps).toBe(2)
  })

  it('ignores heading-looking lines inside fenced code and keeps counting after the fence closes', () => {
    const summary = summarizeNativeChatReasoning(
      [
        '# Real heading',
        '',
        '```bash',
        '# not a heading',
        '## also not a heading',
        '1. not a step',
        '```',
        '',
        '## After the fence'
      ].join('\n')
    )

    expect(summary.headings.map((heading) => heading.text)).toEqual([
      'Real heading',
      'After the fence'
    ])
    expect(summary.headings.map((heading) => heading.headingIndex)).toEqual([0, 1])
    expect(summary.numberedSteps).toBe(0)
    expect(summary.skipsCode).toBe(true)
  })

  it('returns an empty outline for prose without headings or steps', () => {
    const summary = summarizeNativeChatReasoning('Thinking about the patch.\n\nLooks fine.')

    expect(summary.headings).toEqual([])
    expect(summary.numberedSteps).toBe(0)
    expect(summary.skipsCode).toBe(false)
  })

  it('does not treat seven hashes or an unspaced hash word as a heading', () => {
    const summary = summarizeNativeChatReasoning('####### seven hashes\n#nohashspace\n# valid')

    expect(summary.headings).toEqual([{ headingIndex: 0, level: 1, text: 'valid' }])
  })
})
