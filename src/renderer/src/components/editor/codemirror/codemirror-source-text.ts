import { Transaction } from '@codemirror/state'
import type { EditorView } from '@codemirror/view'
import {
  detectDominantEol,
  restoreEol,
  toLf
} from '../../../../../shared/editor/saving/editor-end-of-line'
import { externalSyncAnnotation } from './breakpoint-gutter'
import { codeMirrorPropSyncChanges } from './codemirror-prop-sync-changes'

export function createSourceSerializer(initial: string) {
  let ending = detectDominantEol(initial)
  return (lfText: string, source: string) => {
    // Keep the file's line ending when an edit temporarily removes its last newline.
    if (source.includes('\n')) {
      ending = detectDominantEol(source)
    }
    return restoreEol(lfText, ending)
  }
}

export function synchronizeCodeMirrorContent(
  view: EditorView,
  content: string,
  followTail: boolean
) {
  const previous = view.state.doc.toString()
  const next = toLf(content)
  if (next === previous) {
    return
  }
  const scroller = view.scrollDOM
  const wasNearBottom =
    followTail && scroller.scrollHeight - scroller.scrollTop - scroller.clientHeight <= 48
  view.dispatch({
    changes: followTail
      ? { from: 0, to: previous.length, insert: next }
      : codeMirrorPropSyncChanges(previous, next),
    annotations: [externalSyncAnnotation.of(true), Transaction.addToHistory.of(false)]
  })
  if (wasNearBottom) {
    requestAnimationFrame(() => {
      if (view.dom.isConnected) {
        scroller.scrollTop = scroller.scrollHeight
      }
    })
  }
}
