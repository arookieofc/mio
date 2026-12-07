import type { Repo } from '../../../shared/repository/repo-types'

import type { Store } from '../../persistence/loading-store/store'
import { getLocalProjectGhExecOptions } from '../../workspaces/execution-host/project-runtime-git-options'
import {
  guardWslUncPathAccess,
  WslDistroStoppedError
} from '../../wsl/filesystem/wsl-unc-access-gate'

/**
 * gh (and its git remote probe) for a WSL repo runs in that distro, which boots it when stopped.
 * A poll refuses instead (E9); `wake` marks a user act, e.g. Refresh, that may start it.
 * `retryStartsIt: false` words the refusal for surfaces whose Retry is itself a background read.
 */
export async function readGitHubRepoUnlessWslStopped<T>(
  store: Store,
  repo: Repo,
  read: () => Promise<T>,
  options: { wake?: boolean; retryStartsIt?: boolean } = {}
): Promise<T> {
  try {
    return await guardWslUncPathAccess(repo.path, read, {
      wake: options.wake,
      wslDistro: getLocalProjectGhExecOptions(store, repo).wslDistro
    })
  } catch (error) {
    if (options.retryStartsIt === false && error instanceof WslDistroStoppedError) {
      throw new WslDistroStoppedError(error.distro, { retryStartsIt: false })
    }
    throw error
  }
}
