import { translate } from '@/i18n/i18n'
import { useAppStore } from '@/store'
import { editorBufferIdOfView } from '@/store/slices/editor/buffers/editor-buffer-views'
import { normalizeRuntimePathForComparison } from '../../../../../shared/file-access/cross-platform-path'
import { openEditorFilesOnHost } from '@/lib/editor/file-operations/editor-language-host'
import type { EditorSourceWorkspace } from '@/lib/editor/file-operations/editor-source-location'
import { canAutoSaveOpenFile, requestEditorFileSave } from '../autosave/editor-autosave'
import { captureEditorDiscardGeneration } from '../save/flush/editor-discard-epoch'
import { dirtyEditorSaveTargets } from '../autosave/editor-autosave-state-projections'
import {
  flushEditorViewsForSave,
  hasPendingEditorBufferChange
} from '../save/flush/editor-pending-flush'

export async function saveWorkspaceBeforeRun(
  workspace: EditorSourceWorkspace,
  assertCurrent: () => void
) {
  if (!useAppStore.getState().settings?.editorSaveBeforeRun) {
    return
  }
  const { worktreeId, root, target } = workspace
  const files = () =>
    openEditorFilesOnHost(target, root, worktreeId, true).filter(canAutoSaveOpenFile)
  const flush = async () => {
    assertCurrent()
    const state = useAppStore.getState()
    const records = new Map(files().map((file) => [editorBufferIdOfView(state, file.id), file.id]))
    const flushed = await Promise.all(
      Array.from(records.values(), (id) => flushEditorViewsForSave(useAppStore.getState, id))
    )
    assertCurrent()
    if (flushed.includes(false)) {
      throw new Error(
        translate('saveBeforeRun.pending', 'Finish the pending editor changes and try again.')
      )
    }
  }
  await flush()
  const dirty = dirtyEditorSaveTargets(useAppStore.getState(), files())
  const generations = dirty.map((file) =>
    captureEditorDiscardGeneration(editorBufferIdOfView(useAppStore.getState(), file.id))
  )
  const paths = new Set<string>()
  for (const file of dirty) {
    const key = normalizeRuntimePathForComparison(file.filePath)
    if (paths.has(key) || file.externalMutation || file.pendingOwnerMigration) {
      throw new Error(
        translate(
          'saveBeforeRun.conflict',
          'Resolve the conflicting edits to {{file}} before running.',
          { file: file.relativePath }
        )
      )
    }
    paths.add(key)
  }
  for (const file of dirty) {
    assertCurrent()
    const live = files().find((candidate) => candidate.id === file.id)
    if (
      !live ||
      normalizeRuntimePathForComparison(live.filePath) !==
        normalizeRuntimePathForComparison(file.filePath)
    ) {
      throw new Error(
        translate(
          'saveBeforeRun.changed',
          'The workspace changed while saving. Review your edits and try again.'
        )
      )
    }
    if (live.isDirty) {
      try {
        await requestEditorFileSave({ fileId: live.id, beforeRun: true })
      } catch (error) {
        throw new Error(
          `${live.relativePath}: ${error instanceof Error ? error.message : String(error)}`
        )
      }
    }
  }
  const assertSaved = () => {
    assertCurrent()
    if (
      files().some(
        (file) => file.isDirty || hasPendingEditorBufferChange(useAppStore.getState(), file.id)
      ) ||
      generations.some((generation) => generation.discarded)
    ) {
      throw new Error(
        translate(
          'saveBeforeRun.changed',
          'The workspace changed while saving. Review your edits and try again.'
        )
      )
    }
  }
  await flush()
  assertSaved()
  return assertSaved
}
