import { requestEditorSaveQuiesce } from '@/components/editor/autosave/editor-autosave'
import {
  beginEditorPathMove,
  settleEditorPathMove
} from '@/components/editor/file-ownership/editor-path-move-inflight'
import { translate as t } from '@/i18n/i18n'
import { moveEditorBookmarks } from '@/lib/editor/bookmarks/editor-bookmark-workspace'
import {
  editorMoveOwnerFromContext,
  isOpenFileOnMoveOwner
} from '@/lib/editor/file-operations/open-editor-move-owner'
import { planOpenEditorTabsForPathChange } from '@/lib/editor/file-operations/remap-open-editor-tabs-for-path-change'
import type { EditorSourceWorkspace } from '@/lib/editor/file-operations/editor-source-location'
import { notifyHostOfMirroredEditorClose } from '@/runtime/web-session-tabs-sync/closing/close-mirrored-editor-tab'
import { contentRekeyOutcome } from '@/runtime/workspace-layout/intents/layout-owner-content-rekeys'
import { useAppStore } from '@/store'
import {
  normalizeRuntimePathForComparison as key,
  isPathInsideOrEqual,
  resolveRuntimePath
} from '../../../../../shared/file-access/cross-platform-path'
import type { OpenIdeaWorkspaceEditStep } from '../../../../../shared/rpc-contract/editor/openidea-workspace-edit'
import { MIO_LAYOUT_OWNER_IS_MAIN } from '../../../../../shared/workspace-layout/layout-owner-switch'

export function workspaceResourceTabs(
  workspace: EditorSourceWorkspace,
  steps: readonly OpenIdeaWorkspaceEditStep[]
) {
  const { worktreeId, root, target } = workspace
  const context = { target, expectedExecutionHostId: 'local' as const }
  const owner = editorMoveOwnerFromContext(context, worktreeId)
  const paths = new Map<string, { path: string; existsAfter: boolean }>()
  const directoryPaths = new Set<string>()
  const removedTabs = new Set<string>()
  let missingBefore = new Set<string>()
  const moves: { fromPath: string; toPath: string; directory: boolean }[] = []
  const absolute = (path: string) => resolveRuntimePath(root, path)
  const add = (path: string, existsAfter: boolean, includeChildren: boolean) => {
    const normalized = key(path)
    paths.set(normalized, { path, existsAfter })
    if (includeChildren) {
      directoryPaths.add(normalized)
    }
  }
  for (const step of steps) {
    if (step.kind === 'rename') {
      const fromPath = absolute(step.from)
      const toPath = absolute(step.to)
      const directory = step.directory === true
      add(fromPath, false, directory)
      add(toPath, true, directory)
      moves.push({ fromPath, toPath, directory })
    } else if (step.kind !== 'edit') {
      add(
        absolute(step.path),
        step.kind === 'create',
        step.kind === 'delete' && step.directory === true
      )
    }
  }

  function pathEntry(normalizedPath: string) {
    const exact = paths.get(normalizedPath)
    if (exact) {
      return exact
    }
    for (const directory of directoryPaths) {
      if (isPathInsideOrEqual(directory, normalizedPath)) {
        return paths.get(directory)
      }
    }
    return undefined
  }

  const forwardMoves = (undo: boolean) =>
    undo
      ? moves.map(({ fromPath, toPath, directory }) => ({
          fromPath: toPath,
          toPath: fromPath,
          directory
        }))
      : moves

  const filesOnOwner = (state = useAppStore.getState()) =>
    state.openFiles.filter(
      (file) =>
        pathEntry(key(file.filePath)) &&
        (file.mode === 'edit' ||
          file.mode === 'markdown-preview' ||
          (file.mode === 'diff' &&
            (file.diffSource === 'staged' || file.diffSource === 'unstaged'))) &&
        isOpenFileOnMoveOwner(state, file, owner)
    )

  const plannedRekeys = (undo: boolean) =>
    forwardMoves(undo).flatMap((move) =>
      planOpenEditorTabsForPathChange({ ...move, worktreePath: root, worktreeId, owner }).filter(
        (change) => !missingBefore.has(change.oldFileId)
      )
    )

  async function hold(undo: boolean, operationId: string, retry: boolean) {
    const files = filesOnOwner()
    if (!retry) {
      missingBefore = new Set(
        files
          .filter(
            (file) =>
              !removedTabs.has(file.id) &&
              (file.externalMutation === 'deleted' || file.externalMutation === 'renamed')
          )
          .map((file) => file.id)
      )
    }
    const destinations = forwardMoves(undo)
    const removing = new Set(
      [...paths.values()].filter((entry) => entry.existsAfter === undo).map((entry) => entry.path)
    )
    const environment = target.kind === 'environment' ? target.environmentId : null
    const scopes = new Set([worktreeId, ...files.map((file) => file.worktreeId)])
    const releases: (() => void)[] = []
    const finish = () => {
      for (const release of releases) {
        release()
      }
      for (const scope of scopes) {
        settleEditorPathMove(`${operationId}:${scope}`)
      }
    }
    for (const scope of scopes) {
      beginEditorPathMove({
        operationId: `${operationId}:${scope}`,
        worktreeId: scope,
        runtimeEnvironmentId: environment,
        sourcePaths: [...removing]
      })
    }
    const assertClean = () => {
      const rekeyTargets = new Set(plannedRekeys(undo).map((change) => key(change.newFilePath)))
      for (const file of filesOnOwner()) {
        if (file.isDirty || file.pendingOwnerMigration || file.externalMutation === 'changed') {
          throw new Error(
            t('ideFix.saveResource', 'Save or discard changes to {{path}} before continuing.', {
              path: file.relativePath
            })
          )
        }
        if (
          destinations.some(({ toPath, directory }) =>
            directory
              ? isPathInsideOrEqual(toPath, file.filePath) &&
                (!missingBefore.has(file.id) || rekeyTargets.has(key(file.filePath)))
              : key(toPath) === key(file.filePath)
          )
        ) {
          throw new Error(
            t(
              'ideFix.closeResourceDestination',
              'Close the destination tab {{path}} before continuing.',
              {
                path: file.relativePath
              }
            )
          )
        }
      }
    }
    try {
      if (!retry) {
        assertClean()
      }
      const holds = await Promise.allSettled(
        files.map(async (file) => {
          releases.push(await requestEditorSaveQuiesce({ fileId: file.id, discard: true }))
        })
      )
      const refused = holds.find((result) => result.status === 'rejected')
      if (refused) {
        throw refused.reason
      }
      if (!retry) {
        assertClean()
      }
      return finish
    } catch (error) {
      finish()
      throw error
    }
  }

  async function reconcile(undo: boolean) {
    const state = useAppStore.getState()
    const rekeys = plannedRekeys(undo)
    let rekeyed = true
    if (rekeys.length) {
      const result = state.rekeyOpenFilesForPathChange({ rekeys })
      rekeyed =
        result.ok &&
        (!MIO_LAYOUT_OWNER_IS_MAIN ||
          (await contentRekeyOutcome(rekeys.map((change) => change.oldFileId))))
      if (rekeyed) {
        const oldIds = new Set(rekeys.map((change) => change.oldFileId))
        for (const file of state.openFiles) {
          if (oldIds.has(file.id) && file.mirroredFromRuntimeSession) {
            notifyHostOfMirroredEditorClose(state, file.worktreeId, file.id)
          }
        }
      }
    }
    for (const { fromPath, toPath } of forwardMoves(undo)) {
      moveEditorBookmarks(context, worktreeId, root, fromPath, toPath)
    }
    const relevantIds = new Set(filesOnOwner().map((file) => file.id))
    useAppStore.setState((current) => ({
      openFiles: current.openFiles.map((file) => {
        const entry = pathEntry(key(file.filePath))
        if (!entry || !relevantIds.has(file.id)) {
          return file
        }
        const alreadyMissing =
          file.externalMutation === 'deleted' || file.externalMutation === 'renamed'
        if (entry.existsAfter === undo) {
          if (missingBefore.has(file.id)) {
            return file
          }
          removedTabs.add(file.id)
          return { ...file, externalMutation: 'deleted' }
        }
        if (alreadyMissing && !removedTabs.delete(file.id)) {
          return file
        }
        // A draft written while the transaction was in flight must stay on screen.
        if (file.isDirty || current.editorDrafts[file.id] !== undefined) {
          return { ...file, externalMutation: 'changed' }
        }
        return {
          ...file,
          externalMutation: undefined,
          fileContentReloadNonce: (file.fileContentReloadNonce ?? 0) + 1
        }
      })
    }))
    return rekeyed
  }

  function withTextPaths(textPaths: ReadonlySet<string>) {
    return { paths: new Set([...textPaths, ...paths.keys()]), directoryPaths }
  }

  return { withTextPaths, pathEntry, hold, reconcile }
}
