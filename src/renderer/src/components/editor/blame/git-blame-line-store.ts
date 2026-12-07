import { useStore } from 'zustand'
import { createStore } from 'zustand/vanilla'
import type { GitBlameCommit } from '../../../../../shared/git/blame/git-blame-types'
import type { RuntimeGitContext } from '@/runtime/source-control/git/runtime-git-client-context'

export type LineBlame = { kind: 'commit'; commit: GitBlameCommit } | { kind: 'uncommitted' }

/**
 * Blame for the focused editor's cursor line, read by the status bar. `ownerId` is the publishing
 * editor, so split panes of one file stay distinct; `stale` keeps the last value (dimmed) while
 * typing or loading so the status bar doesn't shift; `released` means its editor is gone and the
 * next active editor may take it over; `git` is null when the commit can't open.
 */
export type FocusedLineBlame = {
  ownerId: string
  fileId: string
  line: LineBlame
  stale: boolean
  released: boolean
  git: RuntimeGitContext | null
}

const focusedLineBlameStore = createStore<FocusedLineBlame | null>(() => null)

export function useFocusedLineBlame(): FocusedLineBlame | null {
  return useStore(focusedLineBlameStore, (state) => state)
}
