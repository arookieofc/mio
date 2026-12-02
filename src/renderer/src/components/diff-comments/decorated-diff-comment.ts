import type { DiffComment } from '../../../../shared/file-review/diff-comment-types'

export type DecoratedDiffComment = Omit<DiffComment, 'side'> &
  ({ side: 'original' } | { side: 'modified' }) & {
    author?: string
    authorAvatarUrl?: string
    createdAtLabel?: string
    status?: 'pending'
    url?: string
    canDelete?: boolean
    canEdit?: boolean
  }
