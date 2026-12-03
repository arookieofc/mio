import { createContext } from 'react'
import type { ReadingProvider, ReadingTranslationSession } from './reading-translation-session'

export type ReadingMode = { page: boolean; revision: number }
export type ReadingTranslationControls = {
  language: string
  languageName: string
  preference: string
  changeLanguage: (value: string) => void
  session: ReadingTranslationSession
  provider: ReadingProvider | null
  mode: ReadingMode
  togglePage: () => void
  start: (onReady: () => void) => void
  checking: boolean
}

export const ReadingTranslationContext = createContext<ReadingTranslationControls | null>(null)
