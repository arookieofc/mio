import type { MiodMigrationSourceCutoverPort } from '../../managed-server/migration/cutover/miod-migration-source'
import { assertMiodMigrationSourceUnchanged } from './miod-migration-source-assertions'
import { releaseMiodMigrationFence } from './miod-migration-source-fence'
import type { SshTargetMiodClaims } from '../targets/ssh-target-miod-claims'
import type { MiodMigrationPreflightStore } from '../targets/ssh-target-miod-preflight'

type SshRelayCutoverDeps = {
  userDataPath: string
  store: MiodMigrationPreflightStore
  claims: SshTargetMiodClaims
  /** Rebuild copied stores for every check so later edits remain visible. */
  freshSource?: () => MiodMigrationPreflightStore
  signal?: AbortSignal
}

export function sshRelayMigrationCutoverPort(
  deps: SshRelayCutoverDeps
): MiodMigrationSourceCutoverPort {
  return {
    verifyFence: (cutover) =>
      assertMiodMigrationSourceUnchanged(
        { userDataPath: deps.userDataPath, store: deps.freshSource?.() ?? deps.store },
        cutover
      ),
    releaseFence: (cutover) => releaseMiodMigrationFence(deps, cutover)
  }
}
