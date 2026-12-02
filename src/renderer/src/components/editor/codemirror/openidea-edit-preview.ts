import {
  detectDominantEol,
  restoreEol
} from '../../../../../shared/editor/saving/editor-end-of-line'
import {
  normalizeRuntimePathForComparison,
  resolveRuntimePath
} from '../../../../../shared/file-access/cross-platform-path'
import type { OpenIdeaRenamePreview } from '../../../../../shared/rpc-contract/editor/openidea-document'
import { openEditorFilesOnHost } from '@/lib/editor/file-operations/editor-language-host'
import {
  assertDraftsCurrent,
  changed,
  updateOpenFiles,
  type PinnedWorkspaceDrafts
} from './openidea-workspace-drafts'
import type { OpenIdeaRoute } from './openidea-editor-route'
import { sendOpenIdeaDocument as send } from './openidea-document-rpc'
async function readEditedDraft(
  route: OpenIdeaRoute,
  handle: string,
  ticket: string,
  draft: string,
  history: boolean
): Promise<string> {
  let text = ''
  while (true) {
    const chunk = await send(route, {
      kind: history ? 'workspaceEditDraft' : 'renameDraft',
      handle,
      ticket,
      draft,
      offset: text.length
    })
    if (chunk.kind !== 'renameDraft' && chunk.kind !== 'workspaceEditDraft') {
      throw new Error('The edited draft is no longer available')
    }
    text += chunk.text
    if (!chunk.remaining) {
      return text
    }
  }
}

export function createEditPreview(
  pinned: PinnedWorkspaceDrafts,
  preview: Pick<OpenIdeaRenamePreview, 'files' | 'ticket'> & { hasCommand?: boolean },
  history: boolean
) {
  const { workspace, handle, version, route, target } = pinned
  const changes = new Map(
    preview.files.map((file) => [
      normalizeRuntimePathForComparison(resolveRuntimePath(workspace.root, file.path)),
      file
    ])
  )
  assertDraftsCurrent(workspace, pinned.drafts)
  const affected = pinned.pins.filter((pin) => changes.has(pin.key) && pinned.drafts.has(pin.key))
  let expected = pinned.drafts
  let pending = false
  let disposed = false
  let awaitingReceipt = false
  let canUndo = false

  async function receipt(undo: boolean) {
    if (!history) {
      const result = await send(route, { kind: 'renameStatus', handle, ticket: preview.ticket })
      if (result.kind !== 'renameStatus') {
        throw new Error('The edit receipt has expired. Check the affected files.')
      }
      return result.applied
    }
    const result = await send(route, {
      kind: 'workspaceEditStatus',
      handle,
      ticket: preview.ticket
    })
    if (result.kind !== 'workspaceEditStatus') {
      throw new Error('The edit receipt has expired. Check the affected files.')
    }
    canUndo = result.canUndo
    return result.phase === (undo ? 'undone' : 'applied')
  }

  async function commit(undo: boolean) {
    if (pending || disposed) {
      throw new Error('This edit preview is unavailable.')
    }
    pending = true
    try {
      if (!(await target.isOwnerCurrent())) {
        throw new Error(changed)
      }
      const acknowledged = awaitingReceipt && (await receipt(undo))
      if (!acknowledged) {
        awaitingReceipt = false
        if (!undo && !target.isCurrent()) {
          throw new Error(changed)
        }
        assertDraftsCurrent(workspace, expected)
        const protectedFile = openEditorFilesOnHost(
          workspace.target,
          workspace.root,
          workspace.worktreeId
        ).find(
          (file) =>
            changes.has(normalizeRuntimePathForComparison(file.filePath)) &&
            (file.readOnly ||
              file.csvPreviewOnly ||
              file.pendingOwnerMigration ||
              file.externalMutation)
        )
        if (protectedFile) {
          throw new Error(
            `Resolve the read-only or changed file before applying edits: ${protectedFile.relativePath}`
          )
        }
      }
      const args = { handle, ticket: preview.ticket, drafts: affected.map((pin) => pin.handle) }
      awaitingReceipt = true
      // Repeat the same operation to recover its post-edit drafts even if the first reply was lost.
      const result = await send(
        route,
        undo
          ? { kind: 'undoWorkspaceEdit', ...args }
          : { kind: history ? 'applyWorkspaceEdit' : 'applyRename', version, ...args }
      )
      if (result.kind === 'workspaceEditStatus' && result.phase === (undo ? 'undone' : 'applied')) {
        canUndo = result.canUndo
      } else if (history || result.kind !== 'renameApplied') {
        throw new Error(changed)
      }
      const updated = new Map<string, string>()
      for (const pin of affected) {
        const text = await readEditedDraft(route, handle, preview.ticket, pin.handle, history)
        const original = pinned.drafts.get(pin.key)
        if (original) {
          updated.set(pin.key, restoreEol(text, detectDominantEol(original.text)))
        }
      }
      updateOpenFiles(workspace, changes, expected, updated)
      const next = new Map(expected)
      for (const [key, text] of updated) {
        const previous = expected.get(key)
        if (previous) {
          next.set(key, { ...previous, text })
        }
      }
      expected = next
      awaitingReceipt = false
    } catch (error) {
      if (awaitingReceipt) {
        const committed = await receipt(undo).catch(() => null)
        if (committed !== null) {
          awaitingReceipt = committed
        }
      }
      throw error
    } finally {
      pending = false
      if (disposed || (!history && !awaitingReceipt)) {
        pinned.release()
      }
    }
  }

  return {
    files: preview.files,
    hasCommand: preview.hasCommand ?? false,
    get awaitingReceipt() {
      return awaitingReceipt
    },
    get canUndo() {
      return canUndo
    },
    apply: () => commit(false),
    undo: () => commit(true),
    dispose() {
      disposed = true
      if (!pending) {
        pinned.release()
      }
    }
  }
}
