export type EditorCommandEntry = {
  id: string
  label: string
  key?: string
  edit: boolean
  run: () => boolean | void
}

export type EditorCommandRequest = {
  viewId: string
  entries: EditorCommandEntry[]
  restoreFocus: () => void
  apply: (entry: EditorCommandEntry) => void
}
