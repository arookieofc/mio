import { Facet, type Text } from '@codemirror/state'
import { ViewPlugin, type EditorView, type ViewUpdate } from '@codemirror/view'
import { translate } from '@/i18n/i18n'
import type { EditorSourceWorkspace } from '@/lib/editor/file-operations/editor-source-location'
import { isWorkspaceSelected } from '@/lib/workspace/ownership/active-workspace-host'
import { useAppStore } from '@/store'
import {
  captureRecentLocationOwner,
  isRecentLocationOwnerCurrent,
  RecentCodeLocations,
  type RecentCodeLocation
} from '@/store/code-intelligence/recent-code-locations'
import { useCodeIntelligenceStore } from '@/store/code-intelligence/use-code-intelligence-store'
import { toRuntimeExecutionHostId } from '../../../../../shared/execution-host/execution-host'
import { externalSyncAnnotation } from './breakpoint-gutter'

type TrackedEditor = {
  owner: NonNullable<ReturnType<typeof captureRecentLocationOwner>>
  filePath: string
  viewId: string
}
const trackedEditor = Facet.define<TrackedEditor>()
const history = new RecentCodeLocations()

function pointAt(doc: Text, position: number) {
  const line = doc.lineAt(position)
  return {
    line: line.number,
    column: position - line.from + 1,
    preview: doc.sliceString(line.from, Math.min(line.to, line.from + 240)).trim()
  }
}

function trackEdit(update: ViewUpdate, editor: TrackedEditor) {
  const { doc } = update.state
  const previous = update.startState.doc
  history.mapFile(editor.owner, editor.filePath, ({ line, column }) => {
    const old = previous.line(Math.min(line, previous.lines))
    return pointAt(doc, update.changes.mapPos(Math.min(old.to, old.from + column - 1), 1))
  })
  const head = update.state.selection.main.head
  let closest = head
  let distance = Infinity
  update.changes.iterChangedRanges((_from, _to, newStart, newEnd) => {
    const position = Math.max(newStart, Math.min(head, newEnd))
    const nextDistance = Math.abs(head - position)
    if (nextDistance < distance) {
      closest = position
      distance = nextDistance
    }
  })
  history.record(editor.owner, editor.filePath, pointAt(doc, closest), true)
}

const tracker = ViewPlugin.define((view) => {
  const editor = view.state.facet(trackedEditor)[0]
  const { owner, filePath, viewId } = editor
  const { workspace } = owner
  const target = workspace.target
  const selection = {
    worktreeId: workspace.worktreeId,
    executionHostId:
      target.kind === 'environment'
        ? toRuntimeExecutionHostId(target.environmentId)
        : ('local' as const)
  }
  const isCurrent = () =>
    view.dom.isConnected &&
    view.inView &&
    isRecentLocationOwnerCurrent(owner) &&
    isWorkspaceSelected(useAppStore.getState(), selection)
  const currentPoint = () => pointAt(view.state.doc, view.state.selection.main.head)
  function open(location: RecentCodeLocation) {
    if (!isCurrent()) {
      return false
    }
    const latest = [...history.list(owner), ...history.list(owner, true)].find(
      (item) => item.id === location.id
    )
    if (!latest) {
      return false
    }
    useCodeIntelligenceStore
      .getState()
      .jumpToLocation(latest, { workspace, filePath, ...currentPoint() })
    return true
  }
  return {
    show() {
      if (isCurrent()) {
        history.record(owner, filePath, currentPoint(), false)
        useCodeIntelligenceStore.setState({
          recentLocationRequest: {
            viewId,
            visits: history.list(owner),
            edits: history.list(owner, true),
            isCurrent,
            open,
            restoreFocus: () => {
              if (isCurrent()) {
                view.focus()
              }
            }
          }
        })
      }
    },
    lastEdit() {
      if (!isCurrent()) {
        return
      }
      const location = history.list(owner, true)[0]
      if (location) {
        open(location)
      } else {
        useCodeIntelligenceStore.getState().showStatusHint({
          viewId,
          text: translate('ideRecentLocations.noEdits', 'No recent edits in this workspace.'),
          tone: 'info'
        })
      }
    },
    update(update: ViewUpdate) {
      if (!isCurrent()) {
        return
      }
      if (
        update.docChanged &&
        !update.state.readOnly &&
        !update.transactions.some((tr) => tr.annotation(externalSyncAnnotation))
      ) {
        trackEdit(update, editor)
      } else if (view.hasFocus && (update.selectionSet || update.focusChanged)) {
        history.record(owner, filePath, currentPoint(), false)
      }
    }
  }
})

export function trackRecentCodeLocations(
  workspace: EditorSourceWorkspace,
  filePath: string,
  viewId: string
) {
  const owner = captureRecentLocationOwner(workspace)
  return owner ? [trackedEditor.of({ owner, filePath, viewId }), tracker] : []
}

export function recentCodeLocationActions(view: EditorView) {
  return view.plugin(tracker) ?? undefined
}
