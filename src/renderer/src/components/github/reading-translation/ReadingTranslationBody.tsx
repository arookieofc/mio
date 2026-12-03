import { useContext, useEffect, useRef, useState, type ReactNode } from 'react'
import { Languages } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useTranslate } from '@/i18n/use-translate'
import {
  ReadingTranslationContext,
  type ReadingTranslationControls
} from './reading-translation-context'

type BodyProps = { source: string; render: (markdown: string) => ReactNode }
type ReadingResult = { attempt: number; text: string } | { attempt: number; failed: true }

export function ReadingTranslationBody({ source, render }: BodyProps) {
  const controls = useContext(ReadingTranslationContext)
  if (!controls || !source.trim()) {
    return <>{render(source)}</>
  }
  return <ReadingCard key={source} source={source} render={render} controls={controls} />
}

function ReadingCard({
  source,
  render,
  controls
}: BodyProps & { controls: ReadingTranslationControls }) {
  const t = useTranslate()
  const { language, languageName, mode, provider, session } = controls
  const [local, setLocal] = useState<{ revision: number; active: boolean } | null>(null)
  const [attempt, setAttempt] = useState(0)
  const [result, setResult] = useState<
    (ReadingResult & { language: string; providerKey: string }) | null
  >(null)
  const manual = local?.revision === mode.revision
  const active = manual ? local.active : mode.page
  const container = useRef<HTMLDivElement>(null)
  const [visibleFor, setVisibleFor] = useState('')
  const pageRequest = JSON.stringify([mode.revision, language, provider?.providerKey])
  const ready = active && (manual || visibleFor === pageRequest)

  useEffect(() => {
    const element = container.current
    if (!active || manual || visibleFor === pageRequest || !element) {
      return
    }
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry?.isIntersecting) {
          setVisibleFor(pageRequest)
          observer.disconnect()
        }
      },
      { rootMargin: '80px' }
    )
    observer.observe(element)
    return () => observer.disconnect()
  }, [active, manual, pageRequest, visibleFor])

  useEffect(() => {
    if (!ready || !provider) {
      return
    }
    const controller = new AbortController()
    const identity = { language, providerKey: provider.providerKey, attempt }
    void session
      .read(source, language, provider, controller.signal)
      .then((text) => {
        if (!controller.signal.aborted) {
          setResult({ ...identity, text })
        }
      })
      .catch(() => {
        if (!controller.signal.aborted) {
          setResult({ ...identity, failed: true })
        }
      })
    return () => controller.abort()
  }, [attempt, language, provider, ready, session, source])

  const current =
    active &&
    result?.language === language &&
    result?.providerKey === provider?.providerKey &&
    result?.attempt === attempt
      ? result
      : null
  const failed = current && 'failed' in current
  const translation = current && 'text' in current ? current.text : null
  const translated = translation !== null && translation !== source
  const select = () => {
    if (active && !failed) {
      setLocal({ revision: mode.revision, active: false })
      return
    }
    controls.start(() => {
      setAttempt((value) => value + 1)
      setLocal({ revision: mode.revision, active: true })
    })
  }
  return (
    <div ref={container} className="min-w-0">
      <div className="flex flex-wrap items-center justify-end gap-2">
        <span role="status" className="text-xs text-muted-foreground">
          {failed
            ? t('githubReading.failed', 'Could not translate this text.')
            : translated
              ? t('githubReading.translated', '{{language}} translation', {
                  language: languageName
                })
              : translation === source
                ? t('githubReading.unchanged', 'Original text shown')
                : ready
                  ? t('githubReading.translating', 'Translating…')
                  : null}
        </span>
        <Button variant="ghost-muted" size="xs" disabled={controls.checking} onClick={select}>
          <Languages aria-hidden />
          {failed
            ? t('githubReading.retry', 'Retry translation')
            : active
              ? t('githubReading.original', 'Show original')
              : t('githubReading.translateTo', 'Translate to {{language}}', {
                  language: languageName
                })}
        </Button>
      </div>
      {translated ? <div lang={language}>{render(translation)}</div> : render(source)}
      {translated && (
        <details className="mt-2 border-t border-border pt-2">
          <summary className="cursor-pointer text-xs text-muted-foreground">
            {t('githubReading.compare', 'Compare with original')}
          </summary>
          <div className="mt-2">{render(source)}</div>
        </details>
      )}
    </div>
  )
}
