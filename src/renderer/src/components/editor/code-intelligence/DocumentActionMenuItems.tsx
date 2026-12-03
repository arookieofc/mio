import { formatKeybindingList } from '../../../../../shared/keybindings/formatting'
import { getShortcutPlatform } from '@/lib/keyboard/shortcut-platform'
import { useTranslate } from '@/i18n/use-translate'
import {
  useCodeIntelligenceStore,
  type CodeContextMenuRequest
} from '@/store/code-intelligence/use-code-intelligence-store'
import type { EditorDocumentAction } from '@/store/code-intelligence/code-intelligence-types'

export function DocumentActionMenuItems({
  menu,
  onClose
}: {
  menu: CodeContextMenuRequest
  onClose: () => void
}) {
  const t = useTranslate()
  const edit = menu.navigation?.editDocument
  function item(action: EditorDocumentAction, title: string, shortcut?: string) {
    return (
      <button
        type="button"
        role="menuitem"
        disabled={menu.readOnly}
        onClick={() => {
          onClose()
          edit?.(action)
        }}
        className="flex w-full items-center justify-between gap-4 rounded px-2 py-1 text-xs hover:bg-accent hover:text-accent-foreground disabled:opacity-45"
      >
        {title}
        {shortcut && (
          <span className="font-mono text-[10px] text-muted-foreground">
            {formatKeybindingList([shortcut], getShortcutPlatform())}
          </span>
        )}
      </button>
    )
  }
  return (
    <>
      {menu.navigation?.hierarchy &&
        (['call', 'type'] as const).map((mode) => (
          <button
            key={mode}
            type="button"
            role="menuitem"
            className="flex w-full items-center gap-2 rounded px-2 py-1 text-xs hover:bg-accent hover:text-accent-foreground"
            onClick={() => {
              const request = menu.navigation?.hierarchy?.(mode, menu.line, menu.column)
              onClose()
              if (request) {
                useCodeIntelligenceStore.setState({ hierarchyRequest: request })
              }
            }}
          >
            {mode === 'call'
              ? t('ideCalls.title', 'Call Hierarchy')
              : t('ideTypes.title', 'Type Hierarchy')}
            <span className="ml-auto font-mono text-[10px] text-muted-foreground">
              {formatKeybindingList(
                [mode === 'call' ? 'Alt+Shift+H' : 'Alt+Shift+T'],
                getShortcutPlatform()
              )}
            </span>
          </button>
        ))}
      {edit && (
        <>
          {item(
            'formatDocument',
            t('ideDocument.format', 'Format Document'),
            menu.hasSelection ? undefined : 'Alt+Shift+F'
          )}
          {menu.hasSelection &&
            item('formatSelection', t('ideDocument.selection', 'Format Selection'), 'Alt+Shift+F')}
          {item('organizeImports', t('ideDocument.imports', 'Organize Imports'), 'Alt+Shift+O')}
        </>
      )}
      {menu.navigation?.quickFixes && (
        <button
          type="button"
          role="menuitem"
          disabled={menu.readOnly}
          onClick={() => {
            const req = menu.navigation?.quickFixes?.(menu.line, menu.column)
            onClose()
            if (req) {
              useCodeIntelligenceStore.setState({ quickFixRequest: req })
            }
          }}
          className="flex w-full items-center justify-between gap-4 rounded px-2 py-1 text-xs hover:bg-accent hover:text-accent-foreground"
        >
          {t('ideFix.title', 'Quick Fix')}
          <span className="font-mono text-[10px] text-muted-foreground">
            {formatKeybindingList(['Mod+.'], getShortcutPlatform())}
          </span>
        </button>
      )}
    </>
  )
}
