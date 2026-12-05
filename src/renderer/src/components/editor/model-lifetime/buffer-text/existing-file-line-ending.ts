import type { editor } from 'monaco-editor'
import type { EditorLineEnding } from '../../../../../../shared/editor/saving/editor-end-of-line'

type EolModel = Pick<editor.ITextModel, 'getEOL'>

// Models that held line breaks the user did not type (loaded or written in); their ending is the file's.
// Why per model: retained models outlive editor mounts and are shared by split panes.
const existingFileModels = new WeakMap<EolModel, true>()

export function isExistingFileModel(model: EolModel): boolean {
  return existingFileModels.has(model)
}

export function markExistingFileModel(model: EolModel): void {
  existingFileModels.set(model, true)
}

/** What a buffer's replacement model must keep: its ending and existing-file status. */
export type BufferLineEndingSnapshot = { eol: EditorLineEnding; existingFile: boolean }

export function snapshotBufferLineEnding(model: EolModel): BufferLineEndingSnapshot {
  return {
    eol: model.getEOL() === '\r\n' ? '\r\n' : '\n',
    existingFile: existingFileModels.has(model)
  }
}
