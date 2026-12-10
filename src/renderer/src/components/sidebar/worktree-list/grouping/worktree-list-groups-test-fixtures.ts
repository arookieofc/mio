import type { Repo } from '../../../../../../shared/repository/repo-types'
import type { Worktree } from '../../../../../../shared/worktree/types'

export const repo: Repo = {
  id: 'repo-1',
  path: '/tmp/mio',
  displayName: 'mio',
  badgeColor: '#000000',
  addedAt: 0
}

export const worktree: Worktree = {
  id: 'wt-1',
  repoId: repo.id,
  path: '/tmp/mio-feature',
  branch: 'refs/heads/feature/super-critical',
  head: 'abc123',
  isBare: false,
  isMainWorktree: false,
  linkedIssue: null,
  linkedPR: null,
  linkedLinearIssue: null,
  isArchived: false,
  comment: '',
  isUnread: false,
  isPinned: false,
  displayName: 'feature/super-critical',
  sortOrder: 0,
  lastActivityAt: 0
}
