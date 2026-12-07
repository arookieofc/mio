import { copyLineDown, insertNewlineAndIndent, isolateHistory } from '@codemirror/commands'
import {
  ensureSyntaxTree,
  foldedRanges,
  syntaxTree,
  syntaxTreeAvailable
} from '@codemirror/language'
import {
  EditorSelection,
  Text,
  type EditorState,
  type Line,
  type StateCommand
} from '@codemirror/state'

const lineBreak = Text.of(['', ''])

export const duplicateLineOrSelection: StateCommand = ({ state, dispatch }) => {
  if (state.readOnly) {
    return false
  }
  if (state.selection.ranges.every((range) => range.empty)) {
    return copyLineDown({ state, dispatch })
  }

  const inserts = new Map<number, Text>()
  const duplicatedLines = new Set<number>()
  const copies = state.selection.ranges.map((range) => {
    if (range.empty) {
      const line = state.doc.lineAt(range.head)
      if (!duplicatedLines.has(line.from)) {
        duplicatedLines.add(line.from)
        const insert = state.doc.slice(line.from, line.to).append(lineBreak)
        inserts.set(line.from, (inserts.get(line.from) ?? Text.empty).append(insert))
      }
      return null
    }
    const text = state.doc.slice(range.from, range.to)
    const previous = inserts.get(range.to) ?? Text.empty
    inserts.set(range.to, previous.append(text))
    return { from: previous.length, to: previous.length + text.length }
  })
  const changes = state.changes(Array.from(inserts, ([from, insert]) => ({ from, insert })))
  const selection = state.selection.ranges.map((range, index) => {
    const copy = copies[index]
    if (!copy) {
      return range.map(changes, 1)
    }
    const start = changes.mapPos(range.to, -1)
    return range.anchor <= range.head
      ? EditorSelection.range(start + copy.from, start + copy.to)
      : EditorSelection.range(start + copy.to, start + copy.from)
  })
  dispatch(
    state.update({
      changes,
      selection: EditorSelection.create(selection, state.selection.mainIndex),
      scrollIntoView: true,
      annotations: isolateHistory.of('full'),
      userEvent: 'input.duplicate'
    })
  )
  return true
}

export const splitEditorLine: StateCommand = ({ state, dispatch }) =>
  insertNewlineAndIndent({
    state,
    dispatch: (tr) => {
      dispatch(
        state.update({
          changes: tr.changes,
          selection: EditorSelection.create(
            state.selection.ranges.map((range) =>
              EditorSelection.cursor(tr.changes.mapPos(range.from, -1))
            ),
            state.selection.mainIndex
          ),
          annotations: isolateHistory.of('full'),
          scrollIntoView: true,
          userEvent: 'input.splitLine'
        })
      )
    }
  })

type SourceTree = ReturnType<typeof syntaxTree>

function lineCommentAt(state: EditorState, tree: SourceTree, line: Line, token: string) {
  let node = tree.resolveInner(line.to, -1)
  while (!node.type.isTop) {
    if (
      /comment/i.test(node.name) &&
      node.from >= line.from &&
      state.sliceDoc(node.from, node.from + token.length) === token
    ) {
      return node.from
    }
    if (!node.parent) {
      break
    }
    node = node.parent
  }
  return null
}

type JoinEdit = { from: number; to: number; omitSpace: boolean; leftComment: boolean }

function joinAt(state: EditorState, tree: SourceTree, left: Line, right: Line): JoinEdit | null {
  const a = left.text.trimEnd()
  const b = right.text.trimStart()
  const start = right.to - b.length
  const token = state.languageDataAt<{ line?: string }>('commentTokens', left.to)[0]?.line
  if (token && (tree.length < right.to || !syntaxTreeAvailable(state, right.to))) {
    return null
  }
  const lineComment = token ? lineCommentAt(state, tree, left, token) : null
  const strip = token && lineComment !== null && lineCommentAt(state, tree, right, token) === start
  if (lineComment !== null && b && !strip) {
    return null
  }
  const to = strip ? start + token.length + (b[token.length] === ' ' ? 1 : 0) : start
  const from = left.from + a.length
  let folded = false
  foldedRanges(state).between(from, to, (start, end) => {
    folded ||= start < to && end > from
  })
  if (folded) {
    return null
  }
  return {
    from,
    to,
    omitSpace: !strip && (/[([{]$/.test(a) || /^[)\]}.,;]/.test(b)),
    leftComment: lineComment !== null
  }
}

export const joinEditorLines: StateCommand = ({ state, dispatch }) => {
  if (state.readOnly) {
    return false
  }
  const boundaries = new Set<number>()
  for (const range of state.selection.ranges) {
    const first = state.doc.lineAt(range.from).number
    const last = state.doc.lineAt(range.to)
    const end = Math.min(
      state.doc.lines,
      Math.max(first + 1, last.number - Number(!range.empty && range.to === last.from))
    )
    for (let number = first; number < end; number++) {
      boundaries.add(number)
    }
  }

  const ordered = [...boundaries].sort((a, b) => a - b)
  const last = ordered.at(-1)
  if (last === undefined) {
    return false
  }
  // Even a short document may still be parsing when its first editing command arrives.
  const tree = ensureSyntaxTree(state, state.doc.line(last + 1).to) ?? syntaxTree(state)
  const edits: JoinEdit[] = []
  for (const number of ordered) {
    const edit = joinAt(state, tree, state.doc.line(number), state.doc.line(number + 1))
    if (!edit) {
      continue
    }
    const previous = edits.at(-1)
    if (previous && previous.to >= edit.from) {
      if (!previous.leftComment) {
        previous.to = edit.to
        previous.omitSpace ||= edit.omitSpace
      }
    } else {
      edits.push(edit)
    }
  }
  if (!edits.length) {
    return false
  }
  const changes = state.changes(
    edits.map(({ from, to, omitSpace }) => ({
      from,
      to,
      insert:
        omitSpace || from === state.doc.lineAt(from).from || to === state.doc.lineAt(to).to
          ? ''
          : ' '
    }))
  )
  const beforeByLine = new Map(edits.map((edit) => [state.doc.lineAt(edit.from).number, edit.from]))
  const ranges = state.selection.ranges.map((range) => {
    const before = range.empty ? beforeByLine.get(state.doc.lineAt(range.head).number) : undefined
    return before === undefined
      ? range.map(changes)
      : EditorSelection.cursor(changes.mapPos(before, -1))
  })
  dispatch(
    state.update({
      changes,
      selection: EditorSelection.create(ranges, state.selection.mainIndex),
      annotations: isolateHistory.of('full'),
      scrollIntoView: true,
      userEvent: 'input.joinLines'
    })
  )
  return true
}
