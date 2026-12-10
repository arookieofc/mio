import { isolateHistory } from '@codemirror/commands'
import { syntaxTree } from '@codemirror/language'
import { EditorSelection, type EditorState } from '@codemirror/state'
import type { Command } from '@codemirror/view'

function partsOfCaseTarget(state: EditorState, from: number, to: number) {
  const parts: { text: string; keep: boolean }[] = []
  let offset = from
  syntaxTree(state).iterate({
    from,
    to,
    enter(node) {
      const start = Math.max(offset, node.from)
      const end = Math.min(to, node.to)
      if (!/escape/i.test(node.name) || start >= end) {
        return
      }
      if (node.from > offset) {
        parts.push({ text: state.sliceDoc(offset, node.from), keep: false })
      }
      parts.push({ text: state.sliceDoc(start, end), keep: true })
      offset = end
      return false
    }
  })
  if (offset < to) {
    parts.push({ text: state.sliceDoc(offset, to), keep: false })
  }
  return parts
}

export const toggleEditorCase: Command = (view) => {
  const { state } = view
  if (state.readOnly) {
    return false
  }

  const targets: { from: number; to: number }[] = []
  const rangeTargets = state.selection.ranges.map((range) => {
    const word = range.empty ? state.wordAt(range.head) : range
    if (!word) {
      return null
    }
    const previous = targets.at(-1)
    if (previous && word.from < previous.to) {
      previous.from = Math.min(previous.from, word.from)
      previous.to = Math.max(previous.to, word.to)
      return previous
    }
    const target = { from: word.from, to: word.to }
    targets.push(target)
    return target
  })
  if (!targets.length) {
    return false
  }

  const parts = targets.map(({ from, to }) => partsOfCaseTarget(state, from, to))
  const lower = parts.some((group) =>
    group.some(({ text, keep }) => !keep && text !== text.toLowerCase())
  )
  const changes = state.changes(
    targets.map((target, index) => ({
      ...target,
      insert: parts[index]
        .map(({ text, keep }) => (keep ? text : lower ? text.toLowerCase() : text.toUpperCase()))
        .join('')
    }))
  )
  const ranges = state.selection.ranges.map((range, index) => {
    const target = rangeTargets[index]
    if (!target) {
      return range.map(changes)
    }
    const from = changes.mapPos(target.from, -1)
    const to = changes.mapPos(target.to, 1)
    return range.anchor <= range.head
      ? EditorSelection.range(from, to)
      : EditorSelection.range(to, from)
  })
  view.dispatch({
    changes,
    selection: EditorSelection.create(ranges, state.selection.mainIndex),
    annotations: isolateHistory.of('full'),
    scrollIntoView: true,
    userEvent: 'input.toggleCase'
  })
  return true
}
