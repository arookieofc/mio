import { useCallback, useEffect, useState, useSyncExternalStore } from 'react'
import type { editor } from 'monaco-editor'
import { useDiffCommentDecorator } from '../../../diff-comments/useDiffCommentDecorator'
import { diffEditorIsSideBySide } from '../monaco-view/diff-editor-word-wrap-options'

type Props = Omit<Parameters<typeof useDiffCommentDecorator>[0], 'editor' | 'onDeleteComment'> & {
  diffEditor: editor.IDiffEditor
}

function inlineOriginalAnchor(changes: readonly editor.ILineChange[], line: number): number {
  let offset = 0
  for (const change of changes) {
    if (line < change.originalStartLineNumber) {
      break
    }
    if (change.originalEndLineNumber === 0 && line === change.originalStartLineNumber) {
      break
    }
    if (line <= change.originalEndLineNumber) {
      // Unified deletions occupy a view zone before the replacement, including at the file start.
      return change.modifiedEndLineNumber === 0
        ? change.modifiedStartLineNumber
        : change.modifiedStartLineNumber - 1
    }
    offset =
      (change.modifiedEndLineNumber || change.modifiedStartLineNumber) -
      (change.originalEndLineNumber || change.originalStartLineNumber)
  }
  return line + offset
}

export function OriginalDiffSectionComments({ diffEditor, ...props }: Props): null {
  const subscribeLayout = useCallback(
    (notify: () => void) => {
      // Monaco updates the inline/split class after laying out the inner editors.
      const sub = diffEditor.getModifiedEditor().onDidLayoutChange(() => queueMicrotask(notify))
      return () => sub.dispose()
    },
    [diffEditor]
  )
  const split = useSyncExternalStore(subscribeLayout, () => diffEditorIsSideBySide(diffEditor))
  const [changes, setChanges] = useState<editor.ILineChange[] | null>(null)
  useEffect(() => {
    if (split) {
      return
    }
    const refresh = (): void => setChanges(diffEditor.getLineChanges())
    const sub = diffEditor.onDidUpdateDiff(refresh)
    refresh()
    return () => sub.dispose()
  }, [diffEditor, split])
  const getViewZoneLine = useCallback(
    (line: number) => (changes ? inlineOriginalAnchor(changes, line) : undefined),
    [changes]
  )
  useDiffCommentDecorator({
    ...props,
    originalDiffEditor: diffEditor,
    editor: split ? diffEditor.getOriginalEditor() : diffEditor.getModifiedEditor(),
    getViewZoneLine: split ? undefined : getViewZoneLine,
    addNoteShortcutEnabled: split && !!props.commentableLineNumbers?.length,
    onDeleteComment: () => {}
  })
  return null
}
