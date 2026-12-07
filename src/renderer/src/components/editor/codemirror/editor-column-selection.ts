import { Prec, StateEffect, StateField, type EditorSelection, EditorState } from '@codemirror/state'
import {
  EditorView,
  keymap,
  showPanel,
  type MouseSelectionStyle,
  type PanelConstructor
} from '@codemirror/view'
import { buttonVariants } from '@/components/ui/button'
import { translate } from '@/i18n/i18n'
import { stepEditorColumn } from './editor-display-columns'
import {
  adjacentColumnLine,
  columnPointAt,
  columnRectangleSelection,
  limitColumnRectangle,
  pointerColumn,
  type ColumnRectangle
} from './editor-column-range'

type ColumnMode = { enabled: boolean; rectangle: ColumnRectangle | null }
const toggleMode = StateEffect.define<boolean>()
const geometryForSelection = new WeakMap<EditorSelection, ColumnRectangle>()

const columnMode = StateField.define<ColumnMode>({
  create: () => ({ enabled: false, rectangle: null }),
  update(value, transaction) {
    let { enabled, rectangle } = value
    for (const effect of transaction.effects) {
      if (effect.is(toggleMode)) {
        enabled = effect.value
      }
    }
    if (transaction.docChanged) {
      rectangle = null
    } else if (transaction.selection) {
      rectangle = geometryForSelection.get(transaction.selection) ?? null
    }
    return enabled === value.enabled && rectangle === value.rectangle
      ? value
      : { enabled, rectangle }
  }
})

const desktopToggle = 'Alt-Shift-Insert'
const macToggle = 'Mod-Shift-8'

export function columnSelectionShortcut(platform: NodeJS.Platform): string {
  return (platform === 'darwin' ? macToggle : desktopToggle).replaceAll('-', '+')
}

function isEnabled(state: EditorState): boolean {
  return state.field(columnMode, false)?.enabled === true
}

function toggleColumnSelection(view: EditorView): boolean {
  view.dispatch({ effects: toggleMode.of(!isEnabled(view.state)) })
  return true
}

export function columnSelectionActions(view: EditorView) {
  const field = view.state.field(columnMode, false)
  return field
    ? {
        active: field.enabled,
        toggle: () => {
          toggleColumnSelection(view)
          view.focus()
        }
      }
    : undefined
}

function selectionFor(view: EditorView, rectangle: ColumnRectangle): EditorSelection | null {
  const limited = limitColumnRectangle(rectangle)
  const selection = columnRectangleSelection(view.state, limited)
  if (selection) {
    geometryForSelection.set(selection, limited)
  }
  return selection
}

function extendColumn(view: EditorView, axis: 'line' | 'column', direction: -1 | 1): boolean {
  const { state } = view
  const field = state.field(columnMode)
  if (!field.enabled) {
    return false
  }
  const main = state.selection.main
  const { anchor, head } = field.rectangle ?? {
    anchor: columnPointAt(state, main.anchor),
    head: columnPointAt(state, main.head)
  }
  const line = axis === 'line' ? adjacentColumnLine(state, head.line, direction) : head.line
  const column =
    axis === 'column'
      ? stepEditorColumn(state.doc.line(head.line).text, head.column, direction, state.tabSize)
      : head.column
  const selection = selectionFor(view, { anchor, head: { line, column } })
  if (selection) {
    view.dispatch({ selection, scrollIntoView: true, userEvent: 'select.column' })
  }
  return true
}

function mouseColumnSelection(view: EditorView, event: MouseEvent): MouseSelectionStyle | null {
  if (event.button !== 0 || event.metaKey || event.ctrlKey) {
    return null
  }
  const rectangleMode = isEnabled(view.state) && !event.altKey
  const temporary = event.altKey && event.shiftKey
  if (!rectangleMode && !temporary) {
    return null
  }
  let anchor = pointerColumn(view, event)
  const original = view.state.selection
  let originalAnchor =
    view.state.field(columnMode).rectangle?.anchor ??
    columnPointAt(view.state, original.main.anchor)
  return {
    update(update) {
      if (update.docChanged) {
        const remap = (point: typeof anchor) => ({
          ...point,
          line: update.state.doc.lineAt(
            update.changes.mapPos(update.startState.doc.line(point.line).from)
          ).number
        })
        anchor = remap(anchor)
        originalAnchor = remap(originalAnchor)
        return true
      }
      return false
    },
    get(event, extend) {
      const start = rectangleMode && extend ? originalAnchor : anchor
      return (
        selectionFor(view, { anchor: start, head: pointerColumn(view, event) }) ??
        view.state.selection
      )
    }
  }
}

const columnPanel: PanelConstructor = (view) => {
  const dom = document.createElement('div')
  dom.className = 'flex justify-end bg-card px-2 py-0.5 text-card-foreground'
  const button = document.createElement('button')
  button.type = 'button'
  button.className = buttonVariants({ variant: 'ghost', size: 'xs' })
  button.setAttribute('data-slot', 'button')
  button.setAttribute('aria-pressed', 'true')
  button.textContent = translate('ideColumnSelection.status', 'Column selection')
  button.onclick = () => {
    toggleColumnSelection(view)
    view.focus()
  }
  dom.append(button)
  return { dom }
}

export const editorColumnSelection = [
  EditorState.allowMultipleSelections.of(true),
  columnMode,
  EditorView.clickAddsSelectionRange.of(
    (event) => event.altKey && !event.shiftKey && !event.ctrlKey && !event.metaKey
  ),
  EditorView.mouseSelectionStyle.of(mouseColumnSelection),
  showPanel.compute([columnMode], (state) => (isEnabled(state) ? columnPanel : null)),
  EditorView.contentAttributes.compute([columnMode], (state): Record<string, string> =>
    isEnabled(state) ? { class: 'cm-mio-column-mode' } : {}
  ),
  EditorView.theme({ '.cm-content.cm-mio-column-mode': { cursor: 'crosshair' } }),
  Prec.high(
    keymap.of([
      { key: desktopToggle, mac: macToggle, run: toggleColumnSelection },
      { key: 'Shift-ArrowUp', run: (view) => extendColumn(view, 'line', -1) },
      { key: 'Shift-ArrowDown', run: (view) => extendColumn(view, 'line', 1) },
      { key: 'Shift-ArrowLeft', run: (view) => extendColumn(view, 'column', -1) },
      { key: 'Shift-ArrowRight', run: (view) => extendColumn(view, 'column', 1) }
    ])
  )
]
