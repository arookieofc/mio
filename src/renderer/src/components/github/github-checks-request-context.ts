import type { GitHubRuntimeHost } from '@/lib/work-items/github/github-source-runtime-context'
import type { GitHubRepositoryIdentity } from '../../../../shared/github/repositories/repository-identity'
import type { GitHubWorkItem } from '../../../../shared/github/work-items/work-item-types'
import type { TaskSourceContext } from '../../../../shared/work-items/task-source-context'
import type { GitHubChecksTabState } from './github-checks-tab-state'

export type GitHubChecksRequestContext = {
  canUseChecksRepoContext: boolean
  runtimeHost: GitHubRuntimeHost | null
  sourceContext?: TaskSourceContext | null
  repoId: string | null
  repoPath: string | null
  item: GitHubWorkItem
  itemRepoId?: string
  itemNumber?: number
  prRepo: GitHubRepositoryIdentity | null
  mountedRef: { current: boolean }
  setChecksState: (updater: (current: GitHubChecksTabState) => GitHubChecksTabState) => void
}
