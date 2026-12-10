import type { OpenIdeaRange } from './openidea-params'

export type OpenIdeaTextEdit = { range: OpenIdeaRange; new_text: string }
export type OpenIdeaRenameFile = {
  path: string
  edits: OpenIdeaTextEdit[]
}
export type OpenIdeaResourcePreview = true | 'directories'

export type OpenIdeaWorkspaceEditStep = { id: number } & (
  | { kind: 'edit'; file: OpenIdeaRenameFile }
  | { kind: 'create'; path: string; directory?: true }
  | { kind: 'delete'; path: string; directory?: true; recursive?: boolean }
  | { kind: 'rename'; from: string; to: string; directory?: true }
)

export type OpenIdeaRenamePreview = {
  kind: 'renamePreview'
  ticket: string
  files: OpenIdeaRenameFile[]
  steps?: OpenIdeaWorkspaceEditStep[]
}
export type OpenIdeaEditTransition = 'apply' | 'undo' | 'redo'
export type OpenIdeaEditStatus = {
  kind: 'workspaceEditStatus'
  phase: 'preview' | 'applied' | 'undone'
  canUndo: boolean
  historyRemainingMs?: number
}
