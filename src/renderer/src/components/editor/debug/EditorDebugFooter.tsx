import { ChevronDown, ChevronUp } from 'lucide-react'
import type { OpenIdeaEditorContext } from '@/lib/editor/file-operations/editor-language-host'
import { useTranslate } from '@/i18n/use-translate'
import { resolveWorkspaceMode } from '@/app-shell/workspace-mode'
import { useAppStore } from '@/store'
import { useDebugSessionStore } from '@/store/debug/use-debug-session-store'
import { Button } from '../../ui/button'
import { EditorLspStatusControls } from '../code-intelligence/EditorLspStatusControls'
import { DebugSessionPanel } from './DebugSessionPanel'

export function EditorDebugFooter({
  context,
  language,
  onOpenOutline
}: {
  context: OpenIdeaEditorContext
  language: string
  onOpenOutline: () => void
}): React.JSX.Element {
  const t = useTranslate()
  const panelOpen = useDebugSessionStore((s) => s.panelOpen)
  const sidebarShowsDebugger = useAppStore(
    (s) =>
      resolveWorkspaceMode(s.settings) === 'code' &&
      s.rightSidebarOpen &&
      s.rightSidebarEffectiveTab === 'debug' &&
      s.activeWorktreeId === context.worktreeId
  )
  const setPanelOpen = useDebugSessionStore((s) => s.setPanelOpen)
  return (
    <div className="@container/debug flex shrink-0 flex-col border-t border-border bg-card/80">
      <div className="flex flex-wrap items-center gap-2 px-3 py-1">
        <EditorLspStatusControls
          filePath={context.filePath}
          context={context}
          language={language}
          onOpenOutline={onOpenOutline}
        />
        {!sidebarShowsDebugger && (
          <Button
            type="button"
            size="xs"
            variant="ghost"
            aria-expanded={panelOpen}
            onClick={() => setPanelOpen(!panelOpen)}
          >
            {panelOpen ? <ChevronDown className="size-3.5" /> : <ChevronUp className="size-3.5" />}
            {t('auto.components.editor.debug.panelToggle', 'Debug Panel')}
          </Button>
        )}
      </div>
      {panelOpen && !sidebarShowsDebugger ? <DebugSessionPanel /> : null}
    </div>
  )
}
