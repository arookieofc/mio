export const MIO_EDITOR_SAVE_DIRTY_FILES_EVENT = 'mio:editor-save-dirty-files'
export const MIO_EDITOR_PREPARE_HOT_EXIT_EVENT = 'mio:editor-prepare-hot-exit'

export type EditorSaveDirtyFilesDetail = {
  claim: () => void
  resolve: () => void
  reject: (message: string) => void
}

export type EditorPrepareHotExitDetail = EditorSaveDirtyFilesDetail
