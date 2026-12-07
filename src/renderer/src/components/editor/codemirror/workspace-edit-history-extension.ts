import { EditorState, Prec } from '@codemirror/state'
import { EditorView, ViewPlugin, keymap } from '@codemirror/view'
import {
  useWorkspaceEditHistory,
  workspaceEditAffectsPath,
  workspaceEditPathPending
} from '@/store/code-intelligence/workspace-edit-history'
import { editorSourceWorkspace } from '@/lib/editor/file-operations/editor-source-location'
import {
  currentWorkspaceEditHistoryScope,
  runWorkspaceEditHistoryAction
} from '../code-intelligence/workspace-edit-history-actions'
import { normalizeRuntimePathForComparison } from '../../../../../shared/file-access/cross-platform-path'
import { externalSyncAnnotation } from './breakpoint-gutter'
import type { CodeIntelBundleContext } from './codemirror-code-intel-bundle'
import {
  peekEditorHistory,
  workspaceHistoryMarkerExtensions,
  workspaceHistoryMarkerField,
  workspaceHistoryMarkerOf,
  workspaceHistoryMarkerTransaction,
  type WorkspaceHistoryDirection
} from './workspace-edit-history-markers'

function recordsFor(scope: string, path: string) {
  const now = Date.now()
  return useWorkspaceEditHistory
    .getState()
    .entries.filter(
      (entry) =>
        entry.scope === scope && workspaceEditAffectsPath(entry, path) && entry.expiresAt > now
    )
}

export function workspaceEditHistoryExtension(getContext: () => CodeIntelBundleContext) {
  const identity = () => {
    const context = getContext()
    const workspace = editorSourceWorkspace(context)
    const scope =
      workspace &&
      currentWorkspaceEditHistoryScope(
        workspace.worktreeId,
        workspace.root,
        workspace.target.kind === 'environment' ? workspace.target.environmentId : null
      )
    return scope ? { scope, path: normalizeRuntimePathForComparison(context.filePath) } : null
  }

  const initial = identity()
  if (!initial) {
    return []
  }
  const path = initial.path
  const scope = initial.scope
  const current = () => {
    const now = identity()
    return now?.scope === scope && now.path === path
  }
  const busy = () => workspaceEditPathPending(scope, path)

  // Bring the local markers up to date after a menu command, and seed a reopened or renamed file.
  function align(view: EditorView) {
    if (view.state.readOnly || !current()) {
      return
    }
    const records = recordsFor(scope, path)
    for (const entry of records) {
      if (!view.state.field(workspaceHistoryMarkerField).has(entry.ticket)) {
        view.dispatch(workspaceHistoryMarkerTransaction(view.state, entry.ticket))
      }
    }
    for (const direction of ['undo', 'redo'] as const) {
      for (let count = 0; count < records.length; count++) {
        const next = peekEditorHistory(view.state, direction)
        const marker = next && workspaceHistoryMarkerOf(next)
        const entry = marker && records.find((item) => item.ticket === marker.ticket)
        if (!next || !entry || entry.undone !== (direction === 'undo')) {
          break
        }
        view.dispatch(next)
      }
    }
  }

  function run(view: EditorView, direction: WorkspaceHistoryDirection) {
    if (view.state.readOnly) {
      return false
    }
    const sameOwner = current()
    if (sameOwner) {
      if (busy()) {
        return true
      }
      align(view)
    }
    while (true) {
      const next = peekEditorHistory(view.state, direction)
      if (!next) {
        return false
      }
      const marker = workspaceHistoryMarkerOf(next)
      if (!marker) {
        view.dispatch(next)
        return true
      }
      const entry = sameOwner
        ? recordsFor(scope, path).find((item) => item.ticket === marker.ticket)
        : undefined
      if (entry && entry.undone === (direction === 'redo')) {
        runWorkspaceEditHistoryAction(scope, direction, marker.ticket)
        return true
      }
      // The workspace history can expire while a CodeMirror view still holds its old marker.
      view.dispatch(next)
    }
  }

  return [
    workspaceHistoryMarkerExtensions,
    ViewPlugin.define((view) => {
      let destroyed = false
      let queued = false
      const queueAlign = () => {
        if (queued) {
          return
        }
        queued = true
        queueMicrotask(() => {
          queued = false
          if (!destroyed) {
            align(view)
          }
        })
      }
      const unsubscribe = useWorkspaceEditHistory.subscribe(queueAlign)
      queueAlign()
      return {
        destroy() {
          destroyed = true
          unsubscribe()
        }
      }
    }),
    Prec.highest(
      keymap.of([
        { key: 'Mod-z', run: (view) => run(view, 'undo'), preventDefault: true },
        {
          key: 'Mod-y',
          mac: 'Mod-Shift-z',
          run: (view) => run(view, 'redo'),
          preventDefault: true
        },
        { linux: 'Ctrl-Shift-z', run: (view) => run(view, 'redo'), preventDefault: true }
      ])
    ),
    Prec.highest(
      EditorView.domEventHandlers({
        beforeinput(event, view) {
          const direction =
            event.inputType === 'historyUndo'
              ? 'undo'
              : event.inputType === 'historyRedo'
                ? 'redo'
                : null
          if (!direction || !run(view, direction)) {
            return false
          }
          event.preventDefault()
          return true
        }
      })
    ),
    EditorState.changeFilter.of(
      (transaction) =>
        !transaction.docChanged ||
        transaction.annotation(externalSyncAnnotation) === true ||
        !busy()
    )
  ]
}
