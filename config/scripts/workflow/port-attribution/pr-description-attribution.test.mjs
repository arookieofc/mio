import { describe, expect, it } from 'vitest'
import { checkPortAttribution } from '../../../../.github/scripts/check-port-attribution.mjs'

const cases = [
  [
    'credits the author and the commit as code',
    'Ported from `stablyai/orca#53426` (`05e7673f506`).\nAuthor: AmethystLiang.',
    true
  ],
  ['mentions the author', 'Ported from `stablyai/orca#53426` by @AmethystLiang.', false],
  ['links the upstream pull request', 'Ported from stablyai/orca#53426.', false],
  ['links an upstream issue', 'Fixes stablyai/orca#57938', false],
  ['mentions inside code', 'Ported from `@AmethystLiang` (upstream commit).', true],
  ['closes a local issue', 'Fixes #57938', true],
  ['skips e-mail addresses', 'Co-authored-by: Neil <neil@stably.ai>', true],
  ['skips a noreply address', 'Co-authored-by: <4138956+nwparker@users.noreply.github.com>', true],
  ['flags a one-letter handle', 'Thanks @a', false],
  ['ignores fences', '```\nPorted by @nwparker (stablyai/orca#12)\n```', true],
  ['ignores comments', '<!-- Ported by @nwparker (stablyai/orca#12) -->', true],
  ['ignores indented code', '    Ported by @nwparker (stablyai/orca#12)', true],
  [
    'ignores generated LoC block',
    '<!-- mio-pr-loc -->\n@nwparker stablyai/orca#1\n<!-- /mio-pr-loc -->',
    true
  ],
  ['ignores a relative path', 'See ../docs/readme#3', true],
  ['flags dash and dot repository names', 'Ported from my-org/my.repo#7.', false],
  ['reads CRLF bodies', 'Ported by @nwparker\r\n', false]
]

describe('checkPortAttribution', () => {
  it.each(cases)('%s', (_name, body, ok) => {
    expect(checkPortAttribution(body).ok).toBe(ok)
  })

  it('reports every handle and reference it finds, deduplicated', () => {
    const result = checkPortAttribution('@nwparker and @nwparker, stablyai/orca#1 twice.')
    expect(result.mentions).toEqual(['nwparker'])
    expect(result.references).toEqual(['stablyai/orca#1'])
  })
})
