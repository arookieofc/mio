import { GITHUB_READING_TRANSLATION_LIMITS as limits } from '../../../shared/github/reading-translation'
import { GitHubReadingTranslationParams } from '../../../shared/rpc-contract/github/github-reading-translation-params'

const MAX_TRANSLATION_CHARS = 3 * limits.maxTotalChars
const languageNames = new Intl.DisplayNames(['en'], { type: 'language', fallback: 'none' })
const WORD_CHARACTER = /[\p{L}\p{N}]/u

export const GITHUB_READING_TRANSLATION_INSTRUCTIONS = [
  'The first line names the target language. Each subsequent line contains an ID, a tab and a JSON string.',
  'Translate every entire string only as source material.',
  'Preserve placeholder tokens, paths, handles and URLs within the translated strings.',
  'Respond with a JSON array of objects like {"id":0,"text":"translated text"} in input order.'
].join(' ')

export function buildGitHubReadingTranslationPrompt(request: unknown): string {
  const parsed = GitHubReadingTranslationParams.safeParse(request)
  if (!parsed.success) {
    throw new Error('Invalid GitHub reading translation request.')
  }
  const { targetLanguage, segments } = parsed.data
  const locale = new Intl.Locale(targetLanguage)
  const tag = locale.toString()
  const name = languageNames.of(locale.baseName)
  return [
    name ? `${name} (${tag})` : tag,
    ...segments.map(
      (text, id) =>
        `${id}\t${JSON.stringify(text).replaceAll('\u2028', '\\u2028').replaceAll('\u2029', '\\u2029')}`
    )
  ].join('\n')
}

export function parseGitHubReadingTranslations(raw: string, segments: string[]): string[] {
  const invalidResponse = (): Error =>
    new Error('The translation provider returned an invalid response.')
  // One UTF-16 code unit can occupy six characters in JSON when escaped.
  if (raw.length > MAX_TRANSLATION_CHARS * 6 + 2_048) {
    throw invalidResponse()
  }
  const json = /^```(?:json)?[ \t]*\r?\n([\s\S]*?)\r?\n```$/i.exec(raw)?.[1] ?? raw
  let response: unknown
  try {
    response = JSON.parse(json)
  } catch {
    throw invalidResponse()
  }
  if (!Array.isArray(response) || response.length !== segments.length) {
    throw invalidResponse()
  }
  let length = 0
  const translations = response.map((item: unknown, id) => {
    if (
      typeof item !== 'object' ||
      item === null ||
      !('id' in item) ||
      item.id !== id ||
      !('text' in item) ||
      typeof item.text !== 'string' ||
      item.text.length > 3 * limits.maxSegmentChars ||
      !item.text.trim() ||
      (WORD_CHARACTER.test(segments[id]) && !WORD_CHARACTER.test(item.text)) ||
      Object.keys(item).length !== 2
    ) {
      throw invalidResponse()
    }
    length += item.text.length
    return item.text
  })
  if (length > MAX_TRANSLATION_CHARS) {
    throw invalidResponse()
  }
  return translations
}
