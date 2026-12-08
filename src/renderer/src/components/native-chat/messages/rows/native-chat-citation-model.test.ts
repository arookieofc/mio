import { describe, expect, it } from 'vitest'
import {
  nativeChatCitationDomain,
  nativeChatCitationPathLabel,
  nativeChatCitationSourcesFromBlocks,
  normalizeNativeChatCitationPath,
  normalizeNativeChatCitationSources,
  normalizeNativeChatCitationUrl
} from './native-chat-citation-model'

describe('the citation model', () => {
  it('normalizes URL scheme, host, default port and fragment but keeps the query', () => {
    expect(normalizeNativeChatCitationUrl('HTTPS://WWW.Example.COM:443/Path?q=1#frag')).toEqual({
      canonicalUrl: 'https://www.example.com/Path?q=1',
      domain: 'www.example.com'
    })
    expect(normalizeNativeChatCitationUrl('https://example.com')?.domain).toBe('example.com')
    expect(nativeChatCitationDomain('www.example.com')).toBe('example.com')
  })

  it('rejects non-web and credential-bearing URLs', () => {
    expect(normalizeNativeChatCitationUrl('file:///etc/passwd')).toBeNull()
    expect(normalizeNativeChatCitationUrl('https://someone:hunter2@example.com')).toBeNull()
    expect(normalizeNativeChatCitationUrl('javascript:alert(1)')).toBeNull()
  })

  it('collapses Windows and POSIX separators so one file is one citation', () => {
    expect(normalizeNativeChatCitationPath('src\\renderer\\app.ts')).toBe('src/renderer/app.ts')
    expect(normalizeNativeChatCitationPath('src//renderer/app.ts')).toBe('src/renderer/app.ts')
    expect(normalizeNativeChatCitationPath('src/renderer/')).toBe('src/renderer')
    expect(nativeChatCitationPathLabel('src/renderer/app.ts')).toBe('app.ts')
    expect(normalizeNativeChatCitationPath('https://example.com/a')).toBeNull()
    expect(normalizeNativeChatCitationPath('   ')).toBeNull()
  })

  it('deduplicates by canonical URL and path, keeping the first title and filling a quote', () => {
    const sources = normalizeNativeChatCitationSources([
      { url: 'https://Example.com/a#top', title: 'First' },
      { url: 'https://example.com/a', title: 'Second', quote: '  quoted  ' },
      { path: 'src\\a.ts', title: 'A' },
      { path: 'src/a.ts' }
    ])
    expect(sources).toHaveLength(2)
    expect(sources[0]).toMatchObject({
      kind: 'web',
      title: 'First',
      location: 'example.com',
      url: 'https://example.com/a',
      quote: 'quoted'
    })
    expect(sources[1]).toMatchObject({
      kind: 'file',
      title: 'A',
      location: 'src/a.ts',
      path: 'src/a.ts'
    })
  })

  it('falls back to the domain or file name and renders nothing without sources', () => {
    const [web, file] = normalizeNativeChatCitationSources([
      { url: 'https://docs.example.com/guide' },
      { path: '/repo/docs/README.md' }
    ])
    expect(web?.title).toBe('docs.example.com')
    expect(file?.title).toBe('README.md')
    expect(normalizeNativeChatCitationSources([{ title: 'no address' }])).toEqual([])
    expect(normalizeNativeChatCitationSources([])).toEqual([])
  })

  it('reads adjacent search annotations from a tool run', () => {
    const sources = nativeChatCitationSourcesFromBlocks([
      {
        type: 'tool-call',
        name: 'web_search',
        input: {},
        webSearchResults: [
          { title: 'Docs', url: 'https://example.com/docs' },
          { title: 'Bad', url: 'not a link' }
        ]
      }
    ])
    expect(sources.map((source) => source.title)).toEqual(['Docs'])
  })
})
