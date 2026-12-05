import { GOLDEN_NOW, repo, wt } from './sidebar-list-golden-factories.test-fixture'

const mio = repo('mio', 'mio', { projectGroupId: 'pg-work' })

const oA = wt(mio, 'feat-a', {
  isPinned: true,
  sortOrder: 50,
  lastActivityAt: GOLDEN_NOW - 1_000,
  linkedPR: 11
})
const oD = wt(mio, 'Zeta', {
  sortOrder: 20,
  manualOrder: 9,
  createdAt: GOLDEN_NOW - 1_000,
  workspaceStatus: 'completed'
})

export const GOLDEN_WORKTREE_IDS = {
  mioFeatA: oA.id,
  mioFeatD: oD.id
}
