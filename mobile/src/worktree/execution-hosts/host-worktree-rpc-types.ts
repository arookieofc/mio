import type { RepoIcon } from '../../../../src/shared/repository/appearance/repo-icon'
import type { ExecutionHostId } from '../../../../src/shared/execution-host/execution-host'

export type RepoSummary = {
  id: string
  displayName: string
  connectionId?: string | null
  executionHostId?: ExecutionHostId | null
  badgeColor?: string
  repoIcon?: RepoIcon | null
}
