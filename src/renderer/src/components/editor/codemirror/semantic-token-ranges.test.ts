import { Text } from '@codemirror/state'
import { describe, expect, it } from 'vitest'
import { semanticTokenRanges } from './semantic-token-ranges'

describe('OpenIDEA semantic token ranges', () => {
  it('decodes UTF-16 columns and clips visible spans across folded gaps', () => {
    const doc = Text.of([
      '// hidden',
      'const s = "🍀"; Sample.read(input)',
      '// hidden',
      'scope.amount'
    ])
    const first = doc.line(2)
    const last = doc.line(4)
    const tokens = {
      data: [
        0, 3, 6, 0, 0, 1, 16, 6, 1, 0, 1, 23, 4, 2, 3, 1, 28, 5, 3, 0, 2, 3, 6, 0, 0, 3, 6, 6, 4, 0
      ],
      tokenTypes: ['comment', 'interface', 'method', 'parameter', 'property'],
      tokenModifiers: ['deprecated', 'static']
    }
    const start = first.from + 18
    const ranges = semanticTokenRanges(doc, tokens, [
      { from: start, to: first.to },
      { from: last.from, to: last.to }
    ])
    expect(
      ranges.map(({ from, to, role, deprecated, staticMember }) => [
        doc.sliceString(from, to),
        role,
        deprecated,
        staticMember
      ])
    ).toEqual([
      ['mple', 'type', false, false],
      ['read', 'function', true, true],
      ['input', 'parameter', false, false],
      ['amount', 'property', false, false]
    ])
  })

  it('skips unknown roles and a token outside its line so syntax styling can show through', () => {
    const doc = Text.of(['const first = 123', 'next'])
    const ranges = semanticTokenRanges(
      doc,
      {
        data: [0, 0, 5, 0, 0, 0, 6, 10_000, 1, 0, 0, 14, 3, 2, 0],
        tokenTypes: ['constructor', 'variable', 'number'],
        tokenModifiers: []
      },
      [{ from: 0, to: doc.length }]
    )
    expect(ranges).toEqual([
      { from: 14, to: 17, role: 'number', deprecated: false, staticMember: false }
    ])
  })
})
