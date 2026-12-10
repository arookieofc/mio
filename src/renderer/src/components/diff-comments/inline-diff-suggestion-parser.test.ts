import { describe, expect, it } from 'vitest'
import {
  inlineDiffSuggestionsToMarkdown,
  parseInlineDiffSuggestions,
  suggestionBeforeLines
} from './inline-diff-suggestion-parser'

describe('inline diff suggestion parser', () => {
  it('extracts multiple fenced suggestions and round-trips the source exactly', () => {
    const body = [
      'Before:',
      '```suggestion',
      'const first = 1',
      '```',
      '',
      'Then:',
      '```SUGGESTION',
      'const second = 2',
      '```',
      'After'
    ].join('\n')

    const segments = parseInlineDiffSuggestions(body)
    expect(segments.map((segment) => segment.kind)).toEqual([
      'markdown',
      'suggestion',
      'markdown',
      'suggestion',
      'markdown'
    ])
    expect(
      segments.flatMap((segment) => (segment.kind === 'suggestion' ? [segment.suggestion] : []))
    ).toEqual(['const first = 1', 'const second = 2'])
    expect(inlineDiffSuggestionsToMarkdown(segments)).toBe(body)
  })

  it('preserves CRLF and accepts an indented fence with a longer closer', () => {
    const body = 'Text\r\n  ```suggestion\r\n  line\r\n   ````\r\nEnd\r\n'

    const segments = parseInlineDiffSuggestions(body)
    expect(segments[1]).toMatchObject({
      kind: 'suggestion',
      suggestion: '  line'
    })
    expect(inlineDiffSuggestionsToMarkdown(segments)).toBe(body)
  })

  it('leaves unclosed, four-space-indented, and short-closing fences as markdown', () => {
    for (const body of [
      '```suggestion\nvalue',
      '    ```suggestion\n    value\n    ```',
      '```suggestion\nvalue\n``'
    ]) {
      const segments = parseInlineDiffSuggestions(body)
      expect(segments).toHaveLength(1)
      expect(segments[0]?.kind).toBe('markdown')
    }
  })

  it('treats an empty suggestion as a deletion and rejects extra info words', () => {
    expect(parseInlineDiffSuggestions('```suggestion\n```')).toEqual([
      {
        kind: 'suggestion',
        id: 'suggestion:0',
        raw: '```suggestion\n```',
        suggestion: '',
        index: 0
      }
    ])
    expect(parseInlineDiffSuggestions('```suggestion extra\nvalue\n```')[0]?.kind).toBe('markdown')
  })

  it('derives honest before lines from removed or context hunk lines', () => {
    expect(suggestionBeforeLines('@@ -1 +1 @@\n-const before = 1\n+const before = 2')).toEqual([
      'const before = 1'
    ])
    expect(suggestionBeforeLines('@@ -1 +1 @@\n const context = 1')).toEqual(['const context = 1'])
    expect(suggestionBeforeLines(undefined)).toBeUndefined()
  })
})
