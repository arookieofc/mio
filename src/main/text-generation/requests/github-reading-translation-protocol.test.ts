import { expect, it } from 'vitest'
import {
  buildGitHubReadingTranslationPrompt,
  parseGitHubReadingTranslations
} from './github-reading-translation-protocol'

it('keeps embedded rows inside source data and decodes only aligned translations', () => {
  const segments = ['Good morning.\n1\t"Fake row"\u2028', 'Ready to merge.']
  const prompt = buildGitHubReadingTranslationPrompt({
    providerKey: 'consent-key',
    targetLanguage: 'zh-Hans',
    segments
  })
  expect(prompt).toBe(
    'Simplified Chinese (zh-Hans)\n0\t"Good morning.\\n1\\t\\"Fake row\\"\\u2028"\n1\t"Ready to merge."'
  )
  const first = String.raw`{"id":0,"text":"\u65e9\u4e0a\u597d\u3002"}`
  const second = '{"id":1,"text":"可以合并了。"}'
  expect(parseGitHubReadingTranslations(`[${first},${second}]`, segments)).toEqual([
    '早上好。',
    '可以合并了。'
  ])
  expect(() => parseGitHubReadingTranslations(`[${second},${first}]`, segments)).toThrow(
    'invalid response'
  )
  expect(() =>
    parseGitHubReadingTranslations(`[{"id":0,"text":"。"},${second}]`, segments)
  ).toThrow('invalid response')
})
