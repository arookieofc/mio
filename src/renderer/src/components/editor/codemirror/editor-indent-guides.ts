import { getIndentUnit } from '@codemirror/language'
import { countColumn, RangeSetBuilder, type EditorState, type Line } from '@codemirror/state'
import {
  Decoration,
  EditorView,
  ViewPlugin,
  type DecorationSet,
  type ViewUpdate
} from '@codemirror/view'

const MAX_INDENT_CHARS = 256
const SAMPLE_LINES = 100

function indentation(state: EditorState, line: Line) {
  const prefix = state.doc.sliceString(line.from, Math.min(line.to, line.from + MAX_INDENT_CHARS))
  const leading = /^[ \t]*/.exec(prefix)?.[0] ?? ''
  return {
    columns: countColumn(leading, state.tabSize),
    tabs: leading.includes('\t'),
    blank: leading.length === line.length
  }
}

function indentationStep(state: EditorState): number {
  const counts = new Map<number, number>()
  let previous = 0
  for (let number = 1; number <= Math.min(state.doc.lines, SAMPLE_LINES); number++) {
    const indent = indentation(state, state.doc.line(number))
    if (indent.blank) {
      continue
    }
    const increase = indent.columns - previous
    if (!indent.tabs && increase >= 2 && increase <= 8) {
      counts.set(increase, (counts.get(increase) ?? 0) + 1)
    }
    previous = indent.columns
  }
  let step = getIndentUnit(state)
  let votes = counts.get(step) ?? 0
  for (const [candidate, count] of counts) {
    if (count > votes) {
      step = candidate
      votes = count
    }
  }
  return step
}

function visibleGuides(view: EditorView, step: number): DecorationSet {
  const { state } = view
  const builder = new RangeSetBuilder<Decoration>()
  let lastLine = 0
  for (const { from, to } of view.visibleRanges) {
    const end = state.doc.lineAt(to).number
    for (
      let number = Math.max(lastLine + 1, state.doc.lineAt(from).number);
      number <= end;
      number++
    ) {
      const line = state.doc.line(number)
      const { columns, tabs } = indentation(state, line)
      const width = tabs ? state.tabSize : step
      if (columns >= width) {
        builder.add(
          line.from,
          line.from,
          Decoration.line({
            class: 'cm-mio-indent-guides',
            attributes: { style: `--mio-indent-width: ${columns}ch; --mio-indent-step: ${width}ch` }
          })
        )
      }
    }
    lastLine = end
  }
  return builder.finish()
}

class VisibleIndentGuides {
  private step: number
  decorations: DecorationSet

  constructor(view: EditorView) {
    this.step = indentationStep(view.state)
    this.decorations = visibleGuides(view, this.step)
  }

  update(update: ViewUpdate): void {
    if (update.docChanged) {
      const previous = update.startState.doc
      const sampleEnd = previous.line(Math.min(previous.lines, SAMPLE_LINES)).to
      if (update.changes.touchesRange(0, sampleEnd)) {
        this.step = indentationStep(update.state)
      }
    }
    if (update.docChanged || update.viewportChanged) {
      this.decorations = visibleGuides(update.view, this.step)
    }
  }
}

export const editorIndentGuides = ViewPlugin.fromClass(VisibleIndentGuides, {
  decorations: (plugin) => plugin.decorations
})

export const editorWhitespaceTheme = EditorView.theme({
  '.cm-mio-indent-guides': {
    backgroundImage:
      'repeating-linear-gradient(to right, transparent 0 calc(var(--mio-indent-step) - 1px), var(--border) calc(var(--mio-indent-step) - 1px) var(--mio-indent-step))',
    backgroundSize: 'var(--mio-indent-width) 1lh',
    backgroundPosition: 'left 6px top',
    backgroundRepeat: 'no-repeat'
  },
  '.cm-highlightSpace': {
    background:
      'radial-gradient(circle, var(--muted-foreground) 0.75px, transparent 1.25px) center no-repeat'
  }
})
