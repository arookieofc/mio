export const GITHUB_READING_TRANSLATION_SETUP_REQUIRED = 'github_reading_model_setup_required'
export const GITHUB_READING_TRANSLATION_TIMEOUT_MS = 120_000

export const GITHUB_READING_TRANSLATION_LIMITS = {
  maxSegments: 32,
  maxSegmentChars: 8_000,
  maxTotalChars: 12_000,
  maxTargetLanguageChars: 64,
  maxProviderKeyChars: 128
} as const

export type GitHubReadingTranslationProvider = {
  providerLabel: string
  providerKey: string
}

export type GitHubReadingTranslationRequest = {
  targetLanguage: string
  providerKey: string
  segments: string[]
}

export type GitHubReadingTranslationResult = {
  translations: string[]
}
