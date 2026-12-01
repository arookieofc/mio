import type { GitHubImageIntake } from '@/components/github/use-github-image-uploads'
import type { WorkspaceResource } from '@/lib/workspace/ownership/workspace-copy-owner'
import type { Dispatch, MutableRefObject, ReactNode, SetStateAction } from 'react'
import type { editor as monacoEditor } from 'monaco-editor'
import type { DecoratedDiffComment } from '../../../diff-comments/decorated-diff-comment'
import type { DiffCommentSubmission } from '../../../diff-comments/diff-comment-view-zone-entry'
import type { DiffSection } from './diff-section-types'

export type DiffSectionLineComment = DiffCommentSubmission & { side: 'LEFT' | 'RIGHT' }

export type DiffSectionItemProps = {
  section: DiffSection
  index: number
  isBranchMode: boolean
  sideBySide: boolean
  isDark: boolean
  sectionHeight: number | undefined
  worktreeId?: string
  /** The combined diff's tab; its review notes belong to the copy it names. */
  noteSource?: WorkspaceResource
  loadSection: (index: number) => void
  loadDeferredSection?: (index: number) => void
  retrySection: (index: number) => void
  toggleSection: (index: number) => void
  openSection: (index: number) => void
  openSectionTitle: string
  onOpenPreview?: (section: DiffSection, index: number) => void
  renderHeaderTrailingContent?: (section: DiffSection, index: number) => ReactNode
  imageUploadAddress?: GitHubImageIntake['address']
  onAddLineComment?: (section: DiffSection, args: DiffSectionLineComment) => Promise<boolean>
  onStageLineComment?: (
    section: DiffSection,
    args: DiffSectionLineComment
  ) => boolean | Promise<boolean>
  hasPendingReview?: boolean
  addLineCommentLabel?: string
  addLineCommentPlaceholder?: string
  inlineComments?: readonly DecoratedDiffComment[]
  getCommentableLineNumbers?: (section: DiffSection) => readonly number[] | undefined
  /** Original-side lines accepted by the hosted review. */
  getCommentableOriginalLineNumbers?: (section: DiffSection) => readonly number[] | undefined
  setSectionHeights: Dispatch<SetStateAction<Record<number, number>>>
  setSections: Dispatch<SetStateAction<DiffSection[]>>
  modifiedEditorsRef: MutableRefObject<Map<number, monacoEditor.IStandaloneCodeEditor>>
  /** `overwrite` comes only from the section's conflict bar. */
  handleSectionSaveRef: MutableRefObject<(index: number, mode?: 'overwrite') => Promise<void>>
}
