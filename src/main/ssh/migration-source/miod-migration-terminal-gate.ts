/** Relay PTYs cannot move to miod: prove host-wide exit or retain possible survivors in the legacy bridge. Lost contact and unaccounted leases never prove exit. */
import {
  isLiveSshPtyLease,
  type SshRemotePtyLease
} from '../../../shared/remote-runtime/ssh/ssh-types'
import type { Store } from '../../persistence/loading-store/store'

export type MiodMigrationTerminalVerdict =
  | { verdict: 'exited'; provenPtyIds: string[] }
  /** COMPAT(legacy-relay-bridge, revisit 2027-01-15): conversion stops nothing; the bridge serves possible surviving leases until relay-proven exit. */
  | {
      verdict: 'bridged'
      relayVerdict: 'live' | 'unverifiable'
      bridgedPtyIds: string[]
      hostTerminals: number
    }
  | {
      verdict: 'live' | 'unverifiable'
      ptyIds: string[]
      reason: string
      /** Terminals the host-wide census counted, which it reports without ids. */
      hostTerminals?: number
    }

type LeaseStore = Pick<Store, 'getSshRemotePtyLeases'>

/** Recheck after fencing blocks new leases: any lease absent from the earlier proof started between checks. */
export function confirmMiodMigrationTerminalsUnderFence(
  store: LeaseStore,
  targetId: string,
  proof: MiodMigrationTerminalVerdict
): MiodMigrationTerminalVerdict {
  if (proof.verdict !== 'exited' && proof.verdict !== 'bridged') {
    return proof
  }
  const proven = new Set(proof.verdict === 'exited' ? proof.provenPtyIds : [])
  // COMPAT(legacy-relay-bridge): a lease the bridge holds is accounted for, never a new terminal.
  const bridged = new Set(proof.verdict === 'bridged' ? proof.bridgedPtyIds : [])
  const leases = store.getSshRemotePtyLeases(targetId).filter((lease) => !bridged.has(lease.ptyId))
  const live = leases.filter(isLiveSshPtyLease)
  if (live.length > 0) {
    return refuse('live', live, 'a terminal started on this host before the fence took hold')
  }
  const unproven = leases.filter((lease) => !proven.has(lease.ptyId))
  if (unproven.some((lease) => lease.state !== 'terminated')) {
    return refuse(
      'unverifiable',
      unproven,
      'a terminal lease appeared on this host that the relay was not asked about'
    )
  }
  return proof
}

function refuse(
  verdict: 'live' | 'unverifiable',
  leases: SshRemotePtyLease[],
  reason: string
): MiodMigrationTerminalVerdict {
  return { verdict, ptyIds: leases.map((lease) => lease.ptyId), reason }
}
