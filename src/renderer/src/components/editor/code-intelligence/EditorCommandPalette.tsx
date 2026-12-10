import { useRef } from 'react'
import {
  CommandDialog,
  CommandEmpty,
  CommandInput,
  CommandItem,
  CommandList
} from '@/components/ui/command'
import { ShortcutKeyCombo } from '@/components/ui/ShortcutKeyCombo'
import { useTranslate } from '@/i18n/use-translate'
import { formatKeybinding } from '../../../../../shared/keybindings/formatting'
import { getShortcutPlatform } from '@/lib/keyboard/shortcut-platform'
import type {
  EditorCommandEntry,
  EditorCommandRequest
} from '@/store/code-intelligence/editor-command-request'
import { useCodeIntelligenceStore } from '@/store/code-intelligence/use-code-intelligence-store'

export function EditorCommandPalette({
  request
}: {
  request: EditorCommandRequest
}): React.JSX.Element {
  const t = useTranslate()
  const chosen = useRef<EditorCommandEntry | null>(null)
  const platform = getShortcutPlatform()
  const close = () => {
    if (useCodeIntelligenceStore.getState().editorCommandRequest === request) {
      useCodeIntelligenceStore.setState({ editorCommandRequest: null })
    }
  }
  const title = t('ideCommands.title', 'Editor Commands')
  const search = t('ideCommands.search', 'Search editor commands…')
  return (
    <CommandDialog
      open
      onOpenChange={(open) => {
        if (!open) {
          close()
        }
      }}
      title={title}
      description={search}
      contentClassName="top-[min(10%,4rem)] w-md"
      commandProps={{ className: 'jump-palette-command' }}
      onCloseAutoFocus={(event) => {
        event.preventDefault()
        request.restoreFocus()
        if (chosen.current) {
          request.apply(chosen.current)
        }
      }}
    >
      <CommandInput aria-label={search} placeholder={search} />
      <CommandList className="max-h-[min(22rem,calc(90dvh-4rem))]">
        <CommandEmpty>{t('ideCommands.noMatches', 'No matching commands')}</CommandEmpty>
        {request.entries.map((entry) => (
          <CommandItem
            key={entry.id}
            keywords={[entry.id]}
            value={entry.label}
            onSelect={() => {
              chosen.current = entry
              close()
            }}
          >
            <span className="min-w-0 flex-1">{entry.label}</span>
            {entry.key && (
              <ShortcutKeyCombo
                size="compact"
                keys={formatKeybinding(entry.key.replaceAll('-', '+'), platform)}
              />
            )}
          </CommandItem>
        ))}
      </CommandList>
    </CommandDialog>
  )
}
