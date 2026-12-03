import type { EditorView } from '@codemirror/view'
import {
  detectDominantEol,
  restoreEol,
  toLf
} from '../../../../../shared/editor/saving/editor-end-of-line'
import { externalSyncAnnotation } from './breakpoint-gutter'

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
  const doc = view.state.doc
  if (toLf(content) === doc.toString()) {
    return
  }
  const scroller = view.scrollDOM
  const wasNearBottom =
    followTail && scroller.scrollHeight - scroller.scrollTop - scroller.clientHeight <= 48
  view.dispatch({
    changes: { from: 0, to: doc.length, insert: content },
    annotations: externalSyncAnnotation.of(true)
  })
  if (wasNearBottom) {
    requestAnimationFrame(() => {
      if (view.dom.isConnected) {
        scroller.scrollTop = scroller.scrollHeight
      }
    })
  }
}
