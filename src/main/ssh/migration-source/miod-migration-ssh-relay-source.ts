import { MIOD_MIGRATION_SSH_RELAY_SOURCE_KIND } from '../../../shared/miod-migration/miod-migration-source-kind'
import type { SshTarget } from '../../../shared/remote-runtime/ssh/ssh-types'
import { collectMiodMigrationSourceCatalog } from '../../persistence/migrating-miod-catalog/source/catalog/miod-source-catalog'
import type { Store } from '../../persistence/loading-store/store'
import { createMiodMigrationManifest } from '../../persistence/migrating-miod-catalog/source/catalog/miod-migration-manifest-export'
import { IDENTITY_MIOD_MIGRATION_PATH_REWRITER } from '../../persistence/migrating-miod-catalog/path-rewrite/miod-migration-path-rewrite'
import type {
  MiodMigrationSource,
  MiodMigrationSourceCutoverPort
} from '../../managed-server/migration/cutover/miod-migration-source'
import { assertMiodMigrationSourceUnchanged } from './miod-migration-source-assertions'
import {
  fenceMiodMigrationSource,
  releaseMiodMigrationFence,
  resolveMiodMigrationFence
} from './miod-migration-source-fence'
import {
  assessMiodMigrationTerminals,
  retireProvenExitedLeases,
  type CensusHostRelayTerminals
} from './miod-migration-terminal-gate'
import type { SshTargetMiodClaims } from '../targets/ssh-target-miod-claims'
import type { MiodMigrationPreflightStore } from '../targets/ssh-target-miod-preflight'
import type { MiodMigrationPaneLeasePredicate } from './miod-migration-bridged-panes'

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

export function createSshRelayMigrationSource(
  deps: SshRelayCutoverDeps & {
    store: MiodMigrationPreflightStore &
      Pick<Store, 'getSshRemotePtyLeases' | 'markSshRemotePtyLease'>
    target: SshTarget
    /** Every relay endpoint on the host's account; without it exit can never be proven. */
    censusHost?: CensusHostRelayTerminals | null
    isBridgedPaneLease?: MiodMigrationPaneLeasePredicate
  }
): MiodMigrationSource {
  const { userDataPath, store, target } = deps
  return {
    ...sshRelayMigrationCutoverPort(deps),
    kind: MIOD_MIGRATION_SSH_RELAY_SOURCE_KIND,
    journalKey: target.id,
    collectCatalog: () => collectMiodMigrationSourceCatalog(store, target),
    exportManifest: (options = {}) =>
      createMiodMigrationManifest(store, target, {
        ...options,
        rewrite: IDENTITY_MIOD_MIGRATION_PATH_REWRITER
      }),
    assessTerminals: () => assessMiodMigrationTerminals(store, target.id, deps.censusHost),
    retireProvenExitedTerminals: (proof) => retireProvenExitedLeases(store, target.id, proof),
    resolveFence: () => resolveMiodMigrationFence(userDataPath, target),
    acquireFence: (args) =>
      fenceMiodMigrationSource({
        userDataPath,
        store,
        claims: deps.claims,
        targetId: target.id,
        isBridgedPaneLease: deps.isBridgedPaneLease,
        ...args
      })
  }
}
