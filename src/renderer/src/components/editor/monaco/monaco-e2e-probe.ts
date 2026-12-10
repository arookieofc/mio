import type { IRange, ISelection } from 'monaco-editor'

export type MonacoE2ESnapshot = {
  canUndo: boolean
  contentHeight: number
  scrollHeight: number
  scrollTop: number
  visibleRanges: IRange[]
  selection: ISelection | null
  valueLength: number
  valueTail: string
  find: {
    open: boolean
    query: string
    activeMatch: string
  }
}

export type MonacoE2EProbe = {
  filePath: string
  restoreLegacySetValueControl: () => void
  restoreScrollTop: (scrollTop: number) => void
  runLegacySetValueAppend: (suffix: string) => void
  snapshot: () => MonacoE2ESnapshot
}
