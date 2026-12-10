import { language, LRLanguage, syntaxTree, syntaxTreeAvailable } from '@codemirror/language'
import { EditorSelection, type EditorState, type SelectionRange } from '@codemirror/state'

type Bounds = { from: number; to: number }

export function hasLocalSelectionTree(state: EditorState): boolean {
  return (
    state.facet(language) instanceof LRLanguage &&
    state.selection.ranges.every(({ to }) => syntaxTreeAvailable(state, to))
  )
}

function nextRange(
  state: EditorState,
  current: SelectionRange,
  hostRanges: readonly Bounds[],
  local: boolean
): SelectionRange {
  let best: Bounds | undefined
  function consider(candidate: Bounds | null) {
    if (
      candidate &&
      candidate.from <= current.from &&
      candidate.to >= current.to &&
      (candidate.from !== current.from || candidate.to !== current.to) &&
      (!best || candidate.to - candidate.from < best.to - best.from)
    ) {
      best = candidate
    }
  }

  consider(state.wordAt(current.from))
  if (local) {
    for (let node = syntaxTree(state).resolveInner(current.from, 1); node;) {
      if (!node.type.isError) {
        consider(node)
      }
      const parent = node.parent
      if (!parent) {
        break
      }
      node = parent
    }
  } else {
    for (const range of hostRanges) {
      consider(range)
    }
    if (!best || (best.from === 0 && best.to === state.doc.length)) {
      const start = state.doc.lineAt(current.from)
      const end = state.doc.lineAt(current.to)
      consider({ from: start.from, to: end.to })
    }
  }
  consider({ from: 0, to: state.doc.length })
  if (!best) {
    return current
  }
  return current.anchor > current.head
    ? EditorSelection.range(best.to, best.from)
    : EditorSelection.range(best.from, best.to)
}

export function nextSyntaxSelection(
  state: EditorState,
  local: boolean,
  hostRanges: readonly Bounds[]
): EditorSelection {
  const { ranges, mainIndex } = state.selection
  return EditorSelection.create(
    ranges.map((range) => nextRange(state, range, hostRanges, local)),
    mainIndex
  )
}
