import { useEffect, useRef } from 'react'
import type { JSX } from 'react'
import { GitBranch, Sparkles } from 'lucide-react'
import {
  ArrowUpIcon,
  CheckTinyIcon,
  ChevDownIcon,
  CursorIcon,
  FileIcon
} from '../storyboard-interaction/storyboard-glyphs'
import { COMMIT_MSG, PR_BODY, PR_TITLE, SHIP_FILES } from './review-migration-scenario'
import { ReviewShipVisualStyles } from './review-animated-visual-ship-styles'
import { useTranslate } from '@/i18n/use-translate'
import { createReviewStoryboardMotion } from './review-storyboard-motion'
import { TextTooltip } from '@/components/ui/tooltip'

export function ReviewShipAnimatedVisual(props: { reducedMotion: boolean }): JSX.Element {
  const t = useTranslate()
  const { reducedMotion } = props
  const rootRef = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    if (reducedMotion) {
      return
    }
    const root = rootRef.current
    if (!root) {
      return
    }

    const cursor = root.querySelector<HTMLDivElement>('[data-cursor]')
    const sparkle = root.querySelector<HTMLButtonElement>('[data-commit-sparkle]')
    const ta = root.querySelector<HTMLDivElement>('[data-commit-textarea]')
    const placeholder = root.querySelector<HTMLSpanElement>('[data-commit-placeholder]')
    const typed = root.querySelector<HTMLSpanElement>('[data-commit-typed]')
    const prGen = root.querySelector<HTMLButtonElement>('[data-pr-gen-btn]')
    const prTitleHost = root.querySelector<HTMLDivElement>('[data-pr-title]')
    const prTitleTyped = root.querySelector<HTMLSpanElement>('[data-pr-title-typed]')
    const prBodyHost = root.querySelector<HTMLDivElement>('[data-pr-body]')
    const prBodyTyped = root.querySelector<HTMLSpanElement>('[data-pr-body-typed]')
    const prCreate = root.querySelector<HTMLButtonElement>('[data-pr-create-btn]')
    if (
      !cursor ||
      !sparkle ||
      !ta ||
      !placeholder ||
      !typed ||
      !prGen ||
      !prTitleHost ||
      !prTitleTyped ||
      !prBodyHost ||
      !prBodyTyped ||
      !prCreate
    ) {
      return
    }
    const prTitlePh = prTitleHost.querySelector<HTMLSpanElement>('.ravs-placeholder')
    const prBodyPh = prBodyHost.querySelector<HTMLSpanElement>('.ravs-placeholder')
    const fileRows = Array.from(root.querySelectorAll<HTMLDivElement>('[data-sc-file]'))

    const { wait, isCancelled, moveCursor, resetCursor, cancel } = createReviewStoryboardMotion(
      root,
      cursor
    )

    const resetState = (): void => {
      placeholder.style.display = ''
      typed.textContent = ''
      sparkle.classList.remove('is-scanning')
      prGen.classList.remove('is-scanning')
      if (prTitlePh) {
        prTitlePh.style.display = ''
      }
      if (prBodyPh) {
        prBodyPh.style.display = ''
      }
      prTitleTyped.textContent = ''
      prBodyTyped.textContent = ''
      prCreate.classList.remove('is-flash', 'is-ready')
      const splitEl = root.querySelector<HTMLDivElement>('[data-sc-split]')
      if (splitEl) {
        splitEl.classList.remove('is-ready')
      }
      fileRows.forEach((row) => row.classList.remove('is-reading'))
      resetCursor()
    }

    // Pulse staged files before generating text to show which diff the AI reads.
    const pulseFileRows = async (holdLastMs = 0): Promise<void> => {
      for (let i = 0; i < fileRows.length; i++) {
        if (isCancelled()) {
          return
        }
        fileRows[i].classList.add('is-reading')
        await wait(220)
        if (i < fileRows.length - 1) {
          fileRows[i].classList.remove('is-reading')
        }
      }
      if (holdLastMs > 0) {
        await wait(holdLastMs)
      }
      fileRows.forEach((row) => row.classList.remove('is-reading'))
    }

    const loop = async (): Promise<void> => {
      while (!isCancelled()) {
        resetState()
        await wait(520)
        if (isCancelled()) {
          return
        }

        cursor.classList.add('is-visible')
        moveCursor(sparkle, 6, 6)
        await wait(620)
        if (isCancelled()) {
          return
        }

        cursor.classList.add('is-clicking')
        await wait(220)
        if (isCancelled()) {
          return
        }
        cursor.classList.remove('is-clicking')
        sparkle.classList.add('is-scanning')
        placeholder.style.display = 'none'
        moveCursor(ta, 200, 10)
        const scanPromise = pulseFileRows(120)
        await wait(380)
        if (isCancelled()) {
          return
        }

        for (const ch of COMMIT_MSG) {
          if (isCancelled()) {
            return
          }
          typed.textContent = (typed.textContent ?? '') + ch
          await wait(ch === '\n' ? 80 : 16)
        }
        await scanPromise
        sparkle.classList.remove('is-scanning')
        // Fade the ready-to-commit signal before PR generation starts.
        const splitEl = root.querySelector<HTMLDivElement>('[data-sc-split]')
        if (splitEl) {
          splitEl.classList.add('is-ready')
        }
        await wait(540)
        if (splitEl) {
          splitEl.classList.remove('is-ready')
        }
        if (isCancelled()) {
          return
        }

        moveCursor(prGen, 11, 11)
        await wait(540)
        if (isCancelled()) {
          return
        }
        cursor.classList.add('is-clicking')
        await wait(220)
        if (isCancelled()) {
          return
        }
        cursor.classList.remove('is-clicking')
        prGen.classList.add('is-scanning')
        // Do not repeat the diff-reading pulse; the commit phase already established that source.
        await wait(420)
        if (isCancelled()) {
          return
        }

        if (prTitlePh) {
          prTitlePh.style.display = 'none'
        }
        for (const ch of PR_TITLE) {
          if (isCancelled()) {
            return
          }
          prTitleTyped.textContent = (prTitleTyped.textContent ?? '') + ch
          await wait(20)
        }
        if (prBodyPh) {
          prBodyPh.style.display = 'none'
        }
        for (const ch of PR_BODY) {
          if (isCancelled()) {
            return
          }
          prBodyTyped.textContent = (prBodyTyped.textContent ?? '') + ch
          await wait(ch === '\n' ? 60 : 10)
        }
        prGen.classList.remove('is-scanning')
        prCreate.classList.add('is-ready')
        await wait(540)
        if (isCancelled()) {
          return
        }
        prCreate.classList.remove('is-ready')

        await wait(2200)
        if (isCancelled()) {
          return
        }
      }
    }

    void loop()

    return cancel
  }, [reducedMotion])

  return (
    <div ref={rootRef} className="ravs-ship-root" data-page="ship">
      <div className="ravs-ship-stack">
        <div className="ravs-sc-card">
          <div className="ravs-sc-header">
            <span className="ravs-sc-ahead">
              <ArrowUpIcon />{' '}
              {t(
                'auto.components.feature.wall.ReviewShipAnimatedVisual.cd8a3a39d7',
                '3 commits ahead'
              )}
            </span>
          </div>
          <div className="ravs-sc-commit-area">
            <div className="ravs-sc-textarea" data-commit-textarea>
              <button
                type="button"
                className="ravs-sc-sparkle"
                data-commit-sparkle
                aria-label={t(
                  'auto.components.feature.wall.ReviewShipAnimatedVisual.d1a7f15876',
                  'Generate commit message with AI'
                )}
              >
                <Sparkles className="size-3.5" />
              </button>
              <span className="ravs-placeholder" data-commit-placeholder>
                {t('auto.components.feature.wall.ReviewShipAnimatedVisual.7347fa5839', 'Message')}
              </span>
              <span data-commit-typed />
              <span className="ravs-caret" />
            </div>
            <div className="ravs-sc-split" data-sc-split>
              <span className="ravs-primary">
                <CheckTinyIcon />{' '}
                {t('auto.components.feature.wall.ReviewShipAnimatedVisual.a079083a6c', 'Commit')}
              </span>
              <span className="ravs-chev">
                <ChevDownIcon />
              </span>
            </div>
          </div>
          <div className="ravs-sc-changes-header">
            <span>
              {t('auto.components.feature.wall.ReviewShipAnimatedVisual.e725000cd7', 'Changes')}{' '}
              <span className="ravs-sc-changes-count">{SHIP_FILES.length}</span>
            </span>
            <span className="ravs-sc-view-all">
              {t('auto.components.feature.wall.ReviewShipAnimatedVisual.ea0100dd15', 'View all')}
            </span>
          </div>
          <div className="ravs-sc-files">
            {SHIP_FILES.map((name) => (
              <div className="ravs-sc-file" data-sc-file key={name}>
                <span className="ravs-sc-ficon">
                  <FileIcon />
                </span>
                <span className="ravs-sc-fname">{name}</span>
                <span className="ravs-sc-fmark">M</span>
              </div>
            ))}
          </div>
        </div>

        <div className="ravs-pr-dialog">
          <div className="ravs-pr-head">
            <div className="ravs-pr-title-text">
              {t(
                'auto.components.feature.wall.ReviewShipAnimatedVisual.c30cd930ff',
                'Create Pull Request'
              )}
            </div>
            <TextTooltip
              text={t(
                'auto.components.feature.wall.ReviewShipAnimatedVisual.e4473d438f',
                'Generate with AI'
              )}
            >
              <button
                type="button"
                className="ravs-pr-gen-btn"
                data-pr-gen-btn
                aria-label={t(
                  'auto.components.feature.wall.ReviewShipAnimatedVisual.e4473d438f',
                  'Generate with AI'
                )}
              >
                <Sparkles className="size-3.5" />
              </button>
            </TextTooltip>
          </div>
          <div className="ravs-pr-body">
            <div className="ravs-pr-field">
              <div className="ravs-pr-field-label">
                {t(
                  'auto.components.feature.wall.ReviewShipAnimatedVisual.ce7d5d3a18',
                  'Base branch'
                )}
              </div>
              <span className="ravs-pr-base">
                <GitBranch className="size-3" />{' '}
                {t('auto.components.feature.wall.ReviewShipAnimatedVisual.3b9b96d6a6', 'main')}
              </span>
            </div>
            <div className="ravs-pr-field">
              <div className="ravs-pr-field-label">
                {t('auto.components.feature.wall.ReviewShipAnimatedVisual.54a093c52d', 'Title')}
              </div>
              <div className="ravs-pr-input" data-pr-title>
                <span className="ravs-placeholder">
                  {t(
                    'auto.components.feature.wall.ReviewShipAnimatedVisual.07da9245cc',
                    'Pull request title'
                  )}
                </span>
                <span data-pr-title-typed />
              </div>
            </div>
            <div className="ravs-pr-field">
              <div className="ravs-pr-field-label">
                {t(
                  'auto.components.feature.wall.ReviewShipAnimatedVisual.3774b80eae',
                  'Description'
                )}
              </div>
              <div className="ravs-pr-input is-body" data-pr-body>
                <span className="ravs-placeholder">
                  {t(
                    'auto.components.feature.wall.ReviewShipAnimatedVisual.bcd5cae3c4',
                    'Pull request description'
                  )}
                </span>
                <span data-pr-body-typed />
              </div>
            </div>
            <div className="ravs-pr-footer">
              <button type="button" className="ravs-pr-btn is-outline">
                {t('auto.components.feature.wall.ReviewShipAnimatedVisual.62544e0852', 'Cancel')}
              </button>
              <button type="button" className="ravs-pr-btn is-solid" data-pr-create-btn>
                {t('auto.components.feature.wall.ReviewShipAnimatedVisual.4d99496b8c', 'Create PR')}
              </button>
            </div>
          </div>
        </div>
      </div>
      <div className="ravs-cursor" data-cursor>
        <CursorIcon />
        <span className="ravs-ripple" />
      </div>
      <ReviewShipVisualStyles />
    </div>
  )
}
