import { useRef, useState } from 'react'
import { MANAGED_ACCOUNT_DISPLAY_NAME_MAX_LENGTH } from '../../../../../shared/agent-accounts/managed-account-display-names'
import type { Translate } from '@/i18n/use-translate'
import { useBlurSaveOnUnmount } from '@/lib/text-input/focus/use-blur-save-on-unmount'
import { isImeCompositionKeyDown } from '@/lib/text-input/ime/ime-composition-keyboard-event'
import { Input } from '../../ui/input'

function returnFocusToActions(input: HTMLInputElement): void {
  const row = input.closest('[data-saved-account-row]')
  requestAnimationFrame(() => {
    if (row?.isConnected && document.activeElement === document.body) {
      row.querySelector<HTMLButtonElement>('[data-saved-account-actions]')?.focus()
    }
  })
}

export function AccountNameInlineEdit({
  displayName,
  email,
  onSave,
  onCancel,
  t
}: {
  displayName?: string
  email: string
  onSave: (displayName: string) => void
  onCancel: () => void
  t: Translate
}): React.JSX.Element {
  const [value, setValue] = useState(displayName ?? '')
  const [initialName] = useState(() => (displayName ?? '').trim())
  const focused = useRef(false)
  const settled = useRef(false)
  const changedName = (): string | null => {
    const next = value.trim()
    return next === initialName || next === (displayName ?? '').trim() ? null : next
  }
  useBlurSaveOnUnmount(
    () => !settled.current,
    () => {
      const next = changedName()
      if (next !== null) {
        settled.current = true
        onSave(next)
      }
    }
  )

  const commit = (): void => {
    if (settled.current) {
      return
    }
    settled.current = true
    const next = changedName()
    if (next === null) {
      onCancel()
    } else {
      onSave(next)
    }
  }

  return (
    <span className="-mx-1 grid min-w-0 max-w-full rounded-sm bg-input/30 px-1 outline outline-1 outline-ring ring-[3px] ring-ring/50">
      <span aria-hidden className="invisible col-start-1 row-start-1 truncate whitespace-pre pr-5">
        {value || email}
      </span>
      <Input
        ref={(input) => {
          if (!input || focused.current) {
            return
          }
          focused.current = true
          input.focus()
          input.select()
        }}
        value={value}
        maxLength={MANAGED_ACCOUNT_DISPLAY_NAME_MAX_LENGTH}
        placeholder={email}
        spellCheck={false}
        autoComplete="off"
        style={{ font: 'inherit' }}
        aria-label={t('accounts.rename.label', 'Display name')}
        aria-description={t(
          'accounts.rename.description',
          'Only the name Mio shows changes. Leave it blank to show {{email}}.',
          { email }
        )}
        onChange={(event) => setValue(event.target.value)}
        onBlur={commit}
        onKeyDown={(event) => {
          event.stopPropagation()
          if (isImeCompositionKeyDown(event)) {
            return
          }
          if (event.key === 'Enter') {
            event.preventDefault()
            returnFocusToActions(event.currentTarget)
            commit()
          } else if (event.key === 'Escape') {
            event.preventDefault()
            settled.current = true
            returnFocusToActions(event.currentTarget)
            onCancel()
          }
        }}
        surface="inline"
        className="col-start-1 row-start-1"
      />
    </span>
  )
}
