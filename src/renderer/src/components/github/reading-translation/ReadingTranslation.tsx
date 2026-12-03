import { useCallback, useMemo, useRef, useState, type ReactNode } from 'react'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { useIntlLocale, useTranslate } from '@/i18n/use-translate'
import { useMountedRef } from '@/hooks/useMountedRef'
import { SUPPORTED_UI_LOCALES } from '../../../../../shared/i18n/ui-locale'
import type { GitHubRepositoryIdentity } from '../../../../../shared/github/repositories/repository-identity'
import type { RuntimeClientTarget } from '../../../../../shared/remote-runtime/host-catalog/runtime-client-target'
import { githubRepoIdentityKey } from '../../../../../shared/github/repositories/repository-identity-key'
import {
  getTaskSourceCacheScope,
  type TaskSourceContext
} from '../../../../../shared/work-items/task-source-context'
import { ReadingTranslationSession, type ReadingProvider } from './reading-translation-session'
import { ReadingTranslationContext } from './reading-translation-context'

export { ReadingTranslationBody } from './ReadingTranslationBody'
export { ReadingTranslationToolbar } from './ReadingTranslationToolbar'

type Props = {
  repository?: GitHubRepositoryIdentity | null
  scopeKey?: string | null
  sourceContext?: TaskSourceContext | null
  ownerTarget?: RuntimeClientTarget
  accountKey?: string | null
  children: ReactNode
}

const preferenceKey = 'github-reading-translation-language'
function readPreference(): string {
  try {
    const stored = window.localStorage.getItem(preferenceKey)
    return SUPPORTED_UI_LOCALES.find((locale) => locale === stored) ?? 'auto'
  } catch {
    return 'auto'
  }
}

export function ReadingTranslationProvider({
  repository,
  scopeKey,
  sourceContext,
  ownerTarget,
  accountKey,
  children
}: Props) {
  const locale = useIntlLocale()
  const [preference, setPreference] = useState(readPreference)
  const changeLanguage = useCallback((value: string) => {
    setPreference(value)
    try {
      window.localStorage.setItem(preferenceKey, value)
    } catch {
      // The selection still applies in this window when storage is unavailable.
    }
  }, [])
  if (!repository || !scopeKey) {
    return <>{children}</>
  }
  const language = preference === 'auto' ? locale : preference
  const repoName = githubRepoIdentityKey(repository)
  const account = accountKey?.trim()
  const repoScope = JSON.stringify([
    repoName,
    ownerTarget?.kind === 'environment' ? ownerTarget.environmentId : null,
    sourceContext ? getTaskSourceCacheScope(sourceContext) : '',
    account
  ])
  return (
    <TranslationScope
      key={JSON.stringify([scopeKey, repoScope])}
      sourceContext={sourceContext}
      ownerTarget={ownerTarget}
      repoName={repoName}
      cacheIdentity={account ? repoScope : null}
      preference={preference}
      changeLanguage={changeLanguage}
      language={language}
      locale={locale}
    >
      {children}
    </TranslationScope>
  )
}

type ConsentRequest = { provider: ReadingProvider; onReady: () => void }

function TranslationScope({
  children,
  sourceContext,
  ownerTarget,
  cacheIdentity,
  repoName,
  preference,
  changeLanguage,
  language,
  locale
}: {
  children: ReactNode
  sourceContext?: TaskSourceContext | null
  ownerTarget?: RuntimeClientTarget
  cacheIdentity: string | null
  repoName: string
  preference: string
  changeLanguage: (value: string) => void
  language: string
  locale: string
}) {
  const t = useTranslate()
  const [session] = useState(
    () => new ReadingTranslationSession(sourceContext, cacheIdentity, ownerTarget)
  )
  const [provider, setProvider] = useState<ReadingProvider | null>(null)
  const [consent, setConsent] = useState<ConsentRequest | null>(null)
  const [error, setError] = useState('')
  const [checking, setChecking] = useState(false)
  const requestInProgress = useRef(false)
  const mounted = useMountedRef()
  const [mode, setMode] = useState({ page: false, revision: 0 })
  const languageName =
    new Intl.DisplayNames([locale], { type: 'language' }).of(language) ?? language
  const start = useCallback(
    (onReady: () => void) => {
      if (requestInProgress.current || consent) {
        return
      }
      requestInProgress.current = true
      setError('')
      setChecking(true)
      void session
        .provider()
        .then((next) => {
          if (!mounted.current) {
            return
          }
          if (session.hasConsent(next)) {
            setProvider((current) =>
              current?.providerKey === next.providerKey &&
              current.providerLabel === next.providerLabel
                ? current
                : next
            )
            onReady()
          } else {
            setConsent({ provider: next, onReady })
          }
        })
        .catch((reason: unknown) => {
          if (mounted.current) {
            setError(
              reason instanceof Error && reason.message
                ? reason.message
                : t('githubReading.providerError', 'Could not load the translation model.')
            )
          }
        })
        .finally(() => {
          requestInProgress.current = false
          if (mounted.current) {
            setChecking(false)
          }
        })
    },
    [consent, mounted, session, t]
  )
  const togglePage = useCallback(() => {
    const update = () =>
      setMode((previous) => ({ page: !previous.page, revision: previous.revision + 1 }))
    if (mode.page) {
      update()
    } else {
      start(update)
    }
  }, [mode.page, start])
  const controls = useMemo(
    () => ({
      language,
      languageName,
      preference,
      changeLanguage,
      session,
      provider,
      mode,
      togglePage,
      start,
      checking
    }),
    [
      changeLanguage,
      checking,
      language,
      languageName,
      mode,
      preference,
      provider,
      session,
      start,
      togglePage
    ]
  )
  return (
    <ReadingTranslationContext.Provider value={controls}>
      {children}
      <Dialog
        open={consent !== null || Boolean(error)}
        onOpenChange={(open) => {
          if (!open) {
            setConsent(null)
            setError('')
          }
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>
              {error
                ? t('githubReading.unavailable', 'Reading translation unavailable')
                : t('githubReading.consentTitle', 'Translate repository content?')}
            </DialogTitle>
            <DialogDescription>
              {consent
                ? t(
                    'githubReading.consentBody',
                    'Send discussion text from {{repository}} to {{provider}} for translation. Your choice applies to this repository and model for this session.',
                    { repository: repoName, provider: consent.provider.providerLabel }
                  )
                : error}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              variant="ghost"
              onClick={() => {
                setConsent(null)
                setError('')
              }}
            >
              {error ? t('common.close', 'Close') : t('common.cancel', 'Cancel')}
            </Button>
            {consent && (
              <Button
                onClick={() => {
                  session.allow(consent.provider)
                  setProvider(consent.provider)
                  consent.onReady()
                  setConsent(null)
                }}
              >
                {t('githubReading.allow', 'Translate')}
              </Button>
            )}
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </ReadingTranslationContext.Provider>
  )
}
