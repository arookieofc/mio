import { useEffect, useRef } from 'react'
import type { JSX } from 'react'
import {
  ClaudeLogo,
  CodexLogo,
  CornerEnterIcon,
  CursorIcon,
  MessageIcon,
  PlusIcon,
  SendIcon
} from '../storyboard-interaction/storyboard-glyphs'
import { NOTE_TARGETS } from './review-migration-scenario'
import { ReviewNotesVisualStyles } from './review-animated-visual-notes-styles'
import { ReviewDiffRows } from './review-notes-diff-rows'
import { resetTerminal, runTerminalPhase } from './review-notes-terminal-phase'
import { useTranslate } from '@/i18n/use-translate'
import { createReviewStoryboardMotion } from './review-storyboard-motion'

// The animation owns timed DOM mutations to avoid React overwriting intermediate beats.
export function ReviewNotesAnimatedVisual(props: { reducedMotion: boolean }): JSX.Element {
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
    const popover = root.querySelector<HTMLDivElement>('[data-note-popover]')
    const popInput = root.querySelector<HTMLDivElement>('[data-pop-input]')
    const popLine = root.querySelector<HTMLSpanElement>('[data-pop-line]')
    const addBtn = root.querySelector<HTMLButtonElement>('[data-add-note-btn]')
    const sendChip = root.querySelector<HTMLSpanElement>('[data-ai-notes-chip]')
    const sendBtn = root.querySelector<HTMLButtonElement>('[data-send-btn]')
    const sendMenu = root.querySelector<HTMLDivElement>('[data-send-menu]')
    const aiCount = root.querySelector<HTMLSpanElement>('[data-ai-count]')
    const diffBody = root.querySelector<HTMLDivElement>('[data-diff-body]')
    const diffScroll = root.querySelector<HTMLDivElement>('[data-diffscroll]')
    const term = root.querySelector<HTMLDivElement>('[data-term]')
    if (
      !cursor ||
      !popover ||
      !popInput ||
      !popLine ||
      !addBtn ||
      !sendChip ||
      !sendBtn ||
      !sendMenu ||
      !aiCount ||
      !diffBody ||
      !diffScroll ||
      !term
    ) {
      return
    }

    const { wait, isCancelled, moveCursor, resetCursor, cancel } = createReviewStoryboardMotion(
      root,
      cursor
    )

    const findDiffRow = (hunk: number, lineIdx: number): HTMLDivElement | null =>
      root.querySelector<HTMLDivElement>(`[data-hunk-idx="${hunk}"][data-line-idx="${lineIdx}"]`)

    const anchorAddBtnTo = (row: HTMLElement): void => {
      const dr = diffBody.getBoundingClientRect()
      const rr = row.getBoundingClientRect()
      const x = rr.left - dr.left + 4
      const y = rr.top - dr.top + (rr.height - 18) / 2
      addBtn.style.left = `${x}px`
      addBtn.style.top = `${y}px`
      addBtn.classList.add('is-visible')
    }

    const anchorPopoverTo = (row: HTMLElement): void => {
      const dr = diffBody.getBoundingClientRect()
      const rr = row.getBoundingClientRect()
      const popH = popover.offsetHeight || 110
      const spaceBelow = dr.bottom - rr.bottom
      const flipAbove = spaceBelow < popH + 12
      if (flipAbove) {
        const yAbove = rr.top - dr.top - popH - 4
        popover.style.top = `${Math.max(8, yAbove)}px`
      } else {
        popover.style.top = `${rr.bottom - dr.top + 4}px`
      }
    }

    const fillPopoverInput = async (text: string): Promise<void> => {
      // Clear the placeholder before cursor arrival so it cannot flash before typing starts.
      popInput.innerHTML = '<span data-pop-typed></span><span class="ravs-caret"></span>'
      const typed = popInput.querySelector<HTMLSpanElement>('[data-pop-typed]')
      if (!typed) {
        return
      }
      for (const ch of text) {
        if (isCancelled()) {
          return
        }
        typed.textContent = (typed.textContent ?? '') + ch
        await wait(18)
      }
    }

    const showSavedNote = (target: { hunk: number; lineIdx: number; body: string }): void => {
      const slot = root.querySelector<HTMLDivElement>(`[data-hunk-slot="${target.hunk}"]`)
      if (!slot) {
        return
      }
      const lineEl = slot.querySelector<HTMLSpanElement>('[data-slot-line]')
      const bodyEl = slot.querySelector<HTMLSpanElement>('[data-slot-body]')
      const row = findDiffRow(target.hunk, target.lineIdx)
      if (row && lineEl) {
        const lns = row.querySelectorAll('.ravs-ln')
        lineEl.textContent = lns[1]?.textContent ?? ''
      }
      if (bodyEl) {
        bodyEl.textContent = target.body
      }
      slot.classList.add('is-visible')
    }

    const resetState = (): void => {
      root.querySelectorAll('[data-hunk-slot]').forEach((el) => el.classList.remove('is-visible'))
      popover.classList.remove('is-visible')
      popInput.innerHTML = ''
      addBtn.classList.remove('is-visible')
      sendChip.classList.remove('is-visible')
      sendMenu.classList.remove('is-visible')
      sendBtn.classList.remove('is-flash')
      aiCount.textContent = '0'
      diffScroll.classList.remove('is-hidden')
      term.classList.remove('is-visible')
      resetTerminal(term)
      resetCursor()
    }

    const getNewLineNo = (target: { hunk: number; lineIdx: number }): string => {
      const row = findDiffRow(target.hunk, target.lineIdx)
      const lns = row?.querySelectorAll('.ravs-ln')
      return lns?.[1]?.textContent ?? '?'
    }

    const loop = async (): Promise<void> => {
      while (!isCancelled()) {
        resetState()
        await wait(520)
        if (isCancelled()) {
          return
        }

        for (let i = 0; i < NOTE_TARGETS.length; i++) {
          const target = NOTE_TARGETS[i]
          const row = findDiffRow(target.hunk, target.lineIdx)
          if (!row) {
            continue
          }

          cursor.classList.add('is-visible')
          moveCursor(row, -8, 4)
          anchorAddBtnTo(row)
          await wait(700)
          if (isCancelled()) {
            return
          }

          moveCursor(addBtn, 4, 4)
          await wait(360)
          if (isCancelled()) {
            return
          }

          cursor.classList.add('is-clicking')
          await wait(220)
          if (isCancelled()) {
            return
          }
          cursor.classList.remove('is-clicking')
          addBtn.classList.remove('is-visible')
          const lns = row.querySelectorAll('.ravs-ln')
          popLine.textContent = lns[1]?.textContent ?? ''
          // Clear before showing the popover to prevent a placeholder flash.
          popInput.innerHTML = ''
          anchorPopoverTo(row)
          popover.classList.add('is-visible')
          moveCursor(popInput, 12, 18)
          await wait(280)
          if (isCancelled()) {
            return
          }

          await fillPopoverInput(target.body)
          if (isCancelled()) {
            return
          }
          await wait(360)
          if (isCancelled()) {
            return
          }

          const addPopBtn = popover.querySelector<HTMLButtonElement>('.ravs-pop-btn.is-add')
          if (addPopBtn) {
            moveCursor(addPopBtn, 30, 10)
          }
          await wait(280)
          if (isCancelled()) {
            return
          }
          cursor.classList.add('is-clicking')
          await wait(200)
          if (isCancelled()) {
            return
          }
          cursor.classList.remove('is-clicking')
          popover.classList.remove('is-visible')
          showSavedNote(target)
          aiCount.textContent = String(i + 1)
          if (!sendChip.classList.contains('is-visible')) {
            sendChip.classList.add('is-visible')
          }
          await wait(620)
          if (isCancelled()) {
            return
          }
        }

        moveCursor(sendBtn, 6, 8)
        await wait(420)
        if (isCancelled()) {
          return
        }
        cursor.classList.add('is-clicking')
        await wait(200)
        if (isCancelled()) {
          return
        }
        cursor.classList.remove('is-clicking')
        sendMenu.classList.add('is-visible')
        await wait(420)
        if (isCancelled()) {
          return
        }

        const claudeRow = sendMenu.querySelector<HTMLDivElement>('[data-send-row="claude"]')
        if (claudeRow) {
          claudeRow.classList.add('is-hot')
          moveCursor(claudeRow, 24, 10)
        }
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
        if (claudeRow) {
          claudeRow.classList.remove('is-hot')
        }
        sendMenu.classList.remove('is-visible')
        sendBtn.classList.add('is-flash')
        await wait(560)
        if (isCancelled()) {
          return
        }
        sendBtn.classList.remove('is-flash')
        cursor.classList.remove('is-visible')

        await runTerminalPhase({
          term,
          diffScroll,
          wait,
          isCancelled,
          getNewLineNo
        })
        if (isCancelled()) {
          return
        }

        await wait(800)
        if (isCancelled()) {
          return
        }
      }
    }

    void loop()

    return cancel
  }, [reducedMotion])

  return (
    <div ref={rootRef} className="ravs-window" data-page="notes">
      <div className="ravs-difftoolbar">
        <span className="ravs-diff-path">
          {t(
            'auto.components.feature.wall.ReviewNotesAnimatedVisual.1eee3a397e',
            'src/server/migrate.ts (diff)'
          )}
        </span>
        <span className="ravs-ai-chip" data-ai-notes-chip>
          <button type="button" className="ravs-count-btn">
            <MessageIcon />{' '}
            {t('auto.components.feature.wall.ReviewNotesAnimatedVisual.5cb213f967', 'AI notes')}{' '}
            <span className="ravs-count-num" data-ai-count>
              0
            </span>
          </button>
          <button type="button" className="ravs-send-btn" data-send-btn>
            <SendIcon />
            <span className="ravs-send-glow" />
          </button>
        </span>
      </div>
      <div className="ravs-diffbody" data-diff-body>
        <div className="ravs-diffscroll" data-diffscroll>
          <ReviewDiffRows />
        </div>
        <div className="ravs-term" data-term aria-hidden>
          <div className="ravs-term-body">
            <div className="ravs-term-line ravs-term-muted" data-term-line-start />
            <div className="ravs-term-line" data-term-line-loaded />
            <div className="ravs-term-line" data-term-line-ack-0 />
            <div className="ravs-term-line" data-term-line-ack-1 />
            <div className="ravs-term-line" data-term-line-tail />
          </div>
        </div>
        <button className="ravs-add-note-btn" data-add-note-btn aria-hidden type="button">
          <PlusIcon />
        </button>
        <div className="ravs-popover" data-note-popover>
          <div className="ravs-pop-label">
            {t('auto.components.feature.wall.ReviewNotesAnimatedVisual.a7a89d8f94', 'Line')}{' '}
            <span data-pop-line>?</span>
          </div>
          <div className="ravs-pop-input" data-pop-input />
          <div className="ravs-pop-footer">
            <button type="button" className="ravs-pop-btn is-cancel">
              {t('auto.components.feature.wall.ReviewNotesAnimatedVisual.271ea0cbf3', 'Cancel')}
            </button>
            <button type="button" className="ravs-pop-btn is-add">
              {t('auto.components.feature.wall.ReviewNotesAnimatedVisual.ea4e45b71b', 'Add note')}
              <CornerEnterIcon />
            </button>
          </div>
        </div>
        <div className="ravs-send-menu" data-send-menu>
          <div className="ravs-menu-section">
            {t(
              'auto.components.feature.wall.ReviewNotesAnimatedVisual.294aaff104',
              'Send notes to'
            )}
          </div>
          <div className="ravs-menu-row" data-send-row="claude">
            <ClaudeLogo />
            <span>
              {t(
                'auto.components.feature.wall.ReviewNotesAnimatedVisual.09094f25e2',
                'Claude Code'
              )}
            </span>
          </div>
          <div className="ravs-menu-row" data-send-row="codex">
            <CodexLogo />
            <span>
              {t('auto.components.feature.wall.ReviewNotesAnimatedVisual.5dbd27c4c2', 'Codex')}
            </span>
          </div>
        </div>
      </div>
      <div className="ravs-cursor" data-cursor>
        <CursorIcon />
        <span className="ravs-ripple" />
      </div>
      <ReviewNotesVisualStyles />
    </div>
  )
}
