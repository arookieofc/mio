import type { GitStagingArea } from '../git/status/git-status-types'

export type WorkspaceSpaceChange = { path: string; area: GitStagingArea }
