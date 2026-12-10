import {
  Facet,
  RangeSet,
  StateEffect,
  StateField,
  type Extension,
  type Range,
  type Text
} from '@codemirror/state'
import {
  EditorView,
  GutterMarker,
  keymap,
  lineNumberMarkers,
  ViewPlugin,
  type ViewUpdate
} from '@codemirror/view'
import { translate } from '@/i18n/i18n'
import { toast } from 'sonner'
import {
  captureBookmarkAnchor,
  mapBookmarkAnchor,
  resolveBookmarkLines
} from '@/lib/editor/bookmarks/editor-bookmark-anchor'
import { showEditorBookmarks } from '@/lib/editor/bookmarks/editor-bookmark-navigation'
import { bookmarkScopeForEditor } from '@/lib/editor/bookmarks/editor-bookmark-workspace'
import {
  isLineBookmark,
  loadEditorBookmarks,
  updateEditorBookmarks,
  useEditorBookmarks,
  type EditorBookmark
} from '@/store/editor-bookmarks'
import { normalizeRuntimePathForComparison } from '../../../../../shared/file-access/cross-platform-path'
import { createNonSecureContextUuid } from '../../../../../shared/identifiers/non-secure-context-uuid'
import { externalSyncAnnotation } from './breakpoint-gutter'
import { revealCodePosition } from './reveal-code-position'

type EditorBookmarkActions = {
  toggle: (view: EditorView, line: number) => boolean
  show: () => boolean
  has: (view: EditorView, line: number) => boolean
}

const editorBookmarkActions = Facet.define<EditorBookmarkActions, EditorBookmarkActions | null>({
  combine: (values) => values[0] ?? null
})

export function bookmarkActionsForLine(view: EditorView, line: number) {
  const actions = view.state.facet(editorBookmarkActions)
  if (!actions) {
    return undefined
  }
  const document = view.state.doc
  return {
    exists: actions.has(view, line),
    toggle: () => {
      if (document === view.state.doc) {
        actions.toggle(view, line)
      }
    },
    show: actions.show
  }
}

class BookmarkMarker extends GutterMarker {
  elementClass = 'cm-mio-bookmark'
}
const marker = new BookmarkMarker()
const replaceMarks = StateEffect.define<readonly EditorBookmark[]>()

function projectBookmarks(doc: Text, marks: readonly EditorBookmark[], candidates = marks) {
  const lines = new Map<string, number>()
  const gutter: Range<GutterMarker>[] = []
  const positions = resolveBookmarkLines(
    doc,
    candidates.map(({ anchor }) => anchor)
  )
  for (const mark of candidates) {
    const line = positions.get(mark.anchor)
    if (line !== undefined) {
      lines.set(mark.id, line)
      gutter.push(marker.range(doc.line(line).from))
    }
  }
  return { marks, lines, gutter: RangeSet.of(gutter, true) }
}

export function createEditorBookmarkExtension(file: {
  scope: string
  path: string
  fileId: string
  viewId: string
}): Extension {
  const pathKey = normalizeRuntimePathForComparison(file.path)
  const belongsToFile = (mark: EditorBookmark) =>
    normalizeRuntimePathForComparison(mark.path) === pathKey
  const readMarks = () =>
    loadEditorBookmarks(file.scope).filter(isLineBookmark).filter(belongsToFile)
  const field = StateField.define({
    create: (state) => projectBookmarks(state.doc, readMarks()),
    update(value, tr) {
      for (const effect of tr.effects) {
        if (effect.is(replaceMarks)) {
          return projectBookmarks(tr.newDoc, effect.value)
        }
      }
      if (!tr.docChanged || value.marks.length === 0) {
        return value
      }
      if (tr.annotation(externalSyncAnnotation)) {
        return projectBookmarks(tr.newDoc, readMarks())
      }
      const mapped = value.marks.map((mark) => {
        const line = value.lines.get(mark.id)
        if (line === undefined) {
          return mark
        }
        const anchor = mapBookmarkAnchor(tr, mark.anchor, line)
        return anchor === mark.anchor ? mark : { ...mark, anchor }
      })
      const candidates =
        tr.isUserEvent('undo') || tr.isUserEvent('redo')
          ? mapped
          : mapped.filter((mark) => value.lines.has(mark.id) && !mark.anchor.detached)
      return projectBookmarks(tr.newDoc, mapped, candidates)
    },
    provide: (field) => lineNumberMarkers.from(field, (value) => value.gutter)
  })

  function toggle(view: EditorView, line: number): boolean {
    if (bookmarkScopeForEditor(file.fileId, file.path) !== file.scope) {
      return false
    }
    const { lines } = view.state.field(field)
    const onLine = new Set(
      Array.from(lines).flatMap(([id, number]) => (number === line ? [id] : []))
    )
    const doc = view.state.doc
    if (line < 1 || line > doc.lines) {
      return false
    }
    updateEditorBookmarks(file.scope, (marks) =>
      onLine.size > 0
        ? marks.filter((item) => !onLine.has(item.id))
        : [
            ...marks,
            {
              id: createNonSecureContextUuid(),
              path: file.path,
              anchor: captureBookmarkAnchor(doc, line)
            }
          ]
    )
    return true
  }

  const sync = ViewPlugin.fromClass(
    class {
      private disposed = false
      private scheduled = false
      private readonly unsubscribe: () => void

      constructor(private readonly view: EditorView) {
        this.unsubscribe = useEditorBookmarks.subscribe((state, prev) => {
          if (
            state.byScope.get(file.scope) !== prev.byScope.get(file.scope) ||
            state.pendingReveal !== prev.pendingReveal
          ) {
            this.schedule()
          }
        })
        this.schedule()
      }

      private schedule() {
        if (this.scheduled) {
          return
        }
        this.scheduled = true
        queueMicrotask(() => {
          this.scheduled = false
          if (!this.disposed) {
            this.flush()
          }
        })
      }

      private flush() {
        const current = this.view.state.field(field).marks
        const stored = readMarks()
        if (current.length !== stored.length || stored.some((mark, i) => mark !== current[i])) {
          this.view.dispatch({ effects: replaceMarks.of(stored) })
        }
        const pending = useEditorBookmarks.getState().pendingReveal
        if (pending?.scope !== file.scope || pending.viewId !== file.viewId) {
          return
        }
        useEditorBookmarks.setState({ pendingReveal: null })
        if (
          pending.expires < Date.now() ||
          bookmarkScopeForEditor(file.fileId, file.path) !== file.scope
        ) {
          return
        }
        const mark = stored.find(({ id }) => id === pending.id)
        const line =
          this.view.state.field(field).lines.get(pending.id) ??
          (mark && resolveBookmarkLines(this.view.state.doc, [mark.anchor]).get(mark.anchor))
        if (line === undefined) {
          toast.error(
            translate('editorBookmarks.lineUnavailable', 'Could not locate the bookmarked line.')
          )
          return
        }
        if (mark && (mark.anchor.line !== line || mark.anchor.detached)) {
          const anchor = captureBookmarkAnchor(this.view.state.doc, line)
          updateEditorBookmarks(file.scope, (marks) =>
            marks.map((item) => (item === mark ? { ...mark, anchor } : item))
          )
        }
        revealCodePosition(this.view, this.view.state.doc.line(line).from)
      }

      update(update: ViewUpdate) {
        if (
          !update.docChanged ||
          !update.transactions.some((tr) => tr.docChanged && !tr.annotation(externalSyncAnnotation))
        ) {
          return
        }
        const before = new Map(update.startState.field(field).marks.map((mark) => [mark.id, mark]))
        const after = new Map(update.state.field(field).marks.map((mark) => [mark.id, mark]))
        updateEditorBookmarks(file.scope, (marks) => {
          let changed = false
          const next = marks.map((mark) => {
            const mapped = after.get(mark.id)
            if (mapped && mapped !== mark && mark === before.get(mark.id)) {
              changed = true
              return mapped
            }
            return mark
          })
          return changed ? next : marks
        })
      }

      destroy() {
        this.disposed = true
        this.unsubscribe()
      }
    }
  )

  const show = () => showEditorBookmarks(file.scope)
  return [
    field,
    sync,
    editorBookmarkActions.of({
      toggle,
      show,
      has: (view, line) => Array.from(view.state.field(field).lines.values()).includes(line)
    }),
    keymap.of([
      {
        key: 'Mod-F2',
        run: (view) => toggle(view, view.state.doc.lineAt(view.state.selection.main.head).number)
      },
      { key: 'Mod-Shift-F2', run: show }
    ]),
    EditorView.theme({
      '.cm-lineNumbers .cm-mio-bookmark': {
        boxShadow: 'inset 2px 0 var(--primary)',
        color: 'var(--foreground)'
      }
    })
  ]
}
