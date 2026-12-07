import type { EditorView } from '@codemirror/view'
import type {
  CodeGotoKind,
  EditorNavigationSource
} from '@/store/code-intelligence/code-intelligence-types'
import { useCodeIntelligenceStore } from '@/store/code-intelligence/use-code-intelligence-store'
import { caretPopupAnchor, posToLineCol, wordAtPosition } from './openidea-text-position'

export type CodeNavigationContext = {
  filePath: string
  workspaceRoot: string | null
  language: string
  readOnly: boolean
}

export type CodeActionKind =
  | CodeGotoKind
  | 'references'
  | 'rename'
  | 'outline'
  | 'previewDefinition'

export function dispatchCodeAction(
  view: EditorView,
  ctx: CodeNavigationContext,
  action: CodeActionKind,
  navigation: EditorNavigationSource | undefined,
  pos?: number,
  coords?: { x: number; y: number }
): void {
  const store = useCodeIntelligenceStore.getState()
  const offset = pos ?? view.state.selection.main.head
  const { line, column } = posToLineCol(view.state.doc, offset)
  const word = wordAtPosition(view.state.doc, offset)?.text ?? ''
  const anchor = coords ?? caretPopupAnchor(view, offset)
  const text = view.state.doc.toString()

  if (action === 'outline') {
    void store.openOutline({
      navigation,
      filePath: ctx.filePath,
      workspaceRoot: ctx.workspaceRoot,
      language: ctx.language,
      text
    })
    return
  }
  if (action === 'references') {
    void store.runFindReferences({
      navigation,
      filePath: ctx.filePath,
      workspaceRoot: ctx.workspaceRoot,
      language: ctx.language,
      text,
      line,
      column,
      word,
      anchor
    })
    return
  }
  if (action === 'rename') {
    if (ctx.readOnly) {
      store.showStatusHint({ text: 'Cannot rename symbols in a read-only file', tone: 'warning' })
      return
    }
    void store.beginRename({
      navigation,
      filePath: ctx.filePath,
      workspaceRoot: ctx.workspaceRoot,
      language: ctx.language,
      text,
      line,
      column,
      word,
      anchor
    })
    return
  }
  const params = {
    navigation,
    filePath: ctx.filePath,
    workspaceRoot: ctx.workspaceRoot,
    language: ctx.language,
    text,
    line,
    column,
    word,
    anchor
  }
  if (action === 'previewDefinition') {
    void store.previewDefinition(params)
  } else {
    void store.runGoto({ ...params, kind: action })
  }
}
