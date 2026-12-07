import type { EditorState } from '@codemirror/state'
import type { EditorView } from '@codemirror/view'
import { translate as t } from '@/i18n/i18n'
import {
  openEditorSource,
  type EditorSourceWorkspace
} from '@/lib/editor/file-operations/editor-source-location'
import type {
  SymbolDeleteRequest,
  SymbolDeleteUsage
} from '@/store/code-intelligence/symbol-delete-request'
import { workspaceReferenceRelativePath } from '@/store/code-intelligence/workspace-reference-search'
import {
  normalizeRuntimePathForComparison,
  resolveRuntimePath
} from '../../../../../shared/file-access/cross-platform-path'
import type { OpenIdeaOutlineItem } from '../../../../../shared/rpc-contract/editor/openidea-document'
import type { OpenIdeaPosition } from '../../../../../shared/rpc-contract/editor/openidea-params'
import { sendOpenIdeaDocument as send } from './openidea-document-rpc'
import type { OpenIdeaEditorDocument } from './openidea-editor-document'
import { openIdeaOffset } from './openidea-text-position'
import {
  assertDraftsCurrent,
  captureDrafts,
  pinWorkspaceDrafts,
  type PinnedWorkspaceDrafts
} from './openidea-workspace-drafts'
import { applySourceCodeEdits } from './source-code-edits'
import { planSymbolDeletion } from './symbol-declaration-deletion'

const MAX_REFERENCE_SYMBOLS = 24
const MAX_REFERENCE_LOCATIONS = 1000

function unavailable() {
  return new Error(
    t('ideSymbolDelete.unavailable', 'The language service could not check this declaration.')
  )
}

function changed() {
  return new Error(
    t('ideSymbolDelete.changed', 'The source or its usages changed. Open Safe Delete again.')
  )
}

function posAt(state: EditorState, offset: number): OpenIdeaPosition {
  const line = state.doc.lineAt(offset)
  return { line: line.number - 1, col: offset - line.from }
}

function targetPositions(item: OpenIdeaOutlineItem) {
  const positions: OpenIdeaPosition[] = []
  const remaining = [item]
  while (remaining.length && positions.length <= MAX_REFERENCE_SYMBOLS) {
    const symbol = remaining.pop()!
    positions.push(symbol.selection_range.start)
    for (let i = symbol.children.length - 1; i >= 0; i--) {
      remaining.push(symbol.children[i])
    }
  }
  return positions
}

async function scanUsages(
  pins: PinnedWorkspaceDrafts,
  state: EditorState,
  plan: NonNullable<ReturnType<typeof planSymbolDeletion>>,
  sourcePath: string,
  signal: AbortSignal
) {
  const positions = targetPositions(plan.item)
  let incomplete = positions.length > MAX_REFERENCE_SYMBOLS
  const results = new Map<string, SymbolDeleteUsage>()
  for (const pos of positions.slice(0, MAX_REFERENCE_SYMBOLS)) {
    signal.throwIfAborted()
    const reply = await send(
      pins.route,
      { kind: 'navigate', action: 'references', handle: pins.handle, version: pins.version, pos },
      signal
    )
    if (reply.kind !== 'locations') {
      throw unavailable()
    }
    incomplete ||= reply.incomplete
    for (const location of reply.items) {
      const relativePath = workspaceReferenceRelativePath(pins.workspace.root, location.path)
      if (location.uri || location.library || !relativePath) {
        incomplete = true
        continue
      }
      const { start, end } = location.range
      if (normalizeRuntimePathForComparison(location.path) === sourcePath) {
        const from = openIdeaOffset(state.doc, start)
        const to = openIdeaOffset(state.doc, end)
        if (from === null || to === null || from > to) {
          incomplete = true
          continue
        }
        if (from >= plan.from && from < plan.to && to <= plan.to) {
          continue
        }
      }
      const label = JSON.stringify([relativePath, start.line, start.col])
      if (!results.has(label) && results.size >= MAX_REFERENCE_LOCATIONS) {
        incomplete = true
        break
      }
      results.set(label, { relativePath, line: start.line + 1, column: start.col + 1 })
    }
  }
  const usages = [...results.values()].sort(
    (a, b) => a.relativePath.localeCompare(b.relativePath) || a.line - b.line || a.column - b.column
  )
  return { usages, incomplete }
}

export function prepareSymbolDeleteRequest(
  view: EditorView,
  document: OpenIdeaEditorDocument,
  workspace: EditorSourceWorkspace,
  filePath: string,
  viewId: string,
  isOwner: () => boolean,
  isReadOnly: () => boolean
): SymbolDeleteRequest {
  const { state } = view
  const relativePath = workspaceReferenceRelativePath(workspace.root, filePath)
  const sourcePath = normalizeRuntimePathForComparison(filePath)
  const selection = state.selection
  const current = () =>
    isOwner() &&
    view.state.doc === state.doc &&
    view.state.selection.eq(selection) &&
    !view.state.readOnly &&
    !isReadOnly()

  return {
    viewId,
    restoreFocus: () => {
      if (isOwner()) {
        view.focus()
      }
    },
    async load(signal) {
      if (!current() || !relativePath || selection.ranges.length !== 1) {
        throw changed()
      }
      const pos = posAt(state, selection.main.head)
      const target = await document.editTarget(state.doc, pos)
      if (!target?.route.navigationProtocol) {
        throw unavailable()
      }
      signal.throwIfAborted()
      const checkedDrafts = captureDrafts(workspace)
      async function check<T>(run: (pins: PinnedWorkspaceDrafts) => Promise<T>): Promise<T> {
        if (!current() || !target || !target.isCurrent() || !(await target.isOwnerCurrent())) {
          throw changed()
        }
        assertDraftsCurrent(workspace, checkedDrafts)
        const pins = await pinWorkspaceDrafts(target, workspace, state.doc)
        try {
          signal.throwIfAborted()
          const result = await run(pins)
          if (!current() || !target.isCurrent() || !(await target.isOwnerCurrent())) {
            throw changed()
          }
          assertDraftsCurrent(workspace, checkedDrafts)
          return result
        } finally {
          pins.release()
        }
      }
      const { plan, result } = await check(async (pins) => {
        const query = { handle: pins.handle, version: pins.version }
        const outline = await send(pins.route, { kind: 'outline', ...query }, signal)
        if (outline.kind !== 'outline') {
          throw unavailable()
        }
        let plan = planSymbolDeletion(state, outline.items, selection.main.head)
        if (!plan) {
          const definition = await send(
            pins.route,
            { kind: 'navigate', action: 'definition', pos, ...query },
            signal
          )
          const location =
            definition.kind === 'locations' && definition.items.length === 1
              ? definition.items[0]
              : null
          if (
            location &&
            !location.uri &&
            !location.library &&
            normalizeRuntimePathForComparison(location.path) === sourcePath
          ) {
            const offset = openIdeaOffset(state.doc, location.range.start)
            if (offset !== null) {
              plan = planSymbolDeletion(state, outline.items, offset)
            }
          }
        }
        if (!plan) {
          throw new Error(
            t(
              'ideSymbolDelete.target',
              'Place the cursor on a standalone declaration in this file.'
            )
          )
        }
        return { plan, result: await scanUsages(pins, state, plan, sourcePath, signal) }
      })

      return {
        ...result,
        name: state.sliceDoc(plan.name.from, plan.name.to),
        relativePath,
        text: state.sliceDoc(plan.from, plan.to),
        fromLine: state.doc.lineAt(plan.from).number,
        toLine: state.doc.lineAt(Math.max(plan.from, plan.to - 1)).number,
        openUsage(usage) {
          if (isOwner()) {
            openEditorSource(
              resolveRuntimePath(workspace.root, usage.relativePath),
              usage.line,
              usage.column,
              workspace
            )
          }
        },
        async apply(applySignal) {
          const rechecked = await check((pins) =>
            scanUsages(pins, state, plan, sourcePath, applySignal)
          )
          applySignal.throwIfAborted()
          if (!current() || JSON.stringify(rechecked) !== JSON.stringify(result)) {
            throw changed()
          }
          assertDraftsCurrent(workspace, checkedDrafts)
          applySourceCodeEdits(
            view,
            [{ from: plan.from, to: plan.to, insert: '', selection: { from: 0, to: 0 } }],
            'input.safeDelete'
          )
        }
      }
    }
  }
}
