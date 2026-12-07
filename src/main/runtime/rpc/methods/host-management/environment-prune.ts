import { EnvironmentPruneParams } from '../../../../../shared/rpc-contract/host-management/environment-prune-params'
import { pruneOrphanedRuntimeEnvironments } from '../../../../ipc/runtime-environments/catalog/runtime-environment-prune'
import { getProfileUserDataPath } from '../../../../mio-profiles/profile-storage-paths'
import { defineMethod } from '../../core'

export const ENVIRONMENT_PRUNE_METHODS = [
  defineMethod({
    name: 'environment.prune',
    permission: 'host-admin',
    params: EnvironmentPruneParams,
    handler: async ({ dryRun, environmentId }, { runtime }) =>
      pruneOrphanedRuntimeEnvironments(runtime.requireStore(), getProfileUserDataPath(), {
        dryRun,
        environmentId
      })
  })
]
