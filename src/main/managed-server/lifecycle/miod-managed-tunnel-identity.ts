import { parsePairingCode } from '../../../shared/remote-runtime/pairing/pairing'
import {
  pairedRuntimeConnectionFromOffer,
  type PairedRuntimeConnection
} from '../../../shared/remote-runtime/pairing/paired-runtime-connection'
import { MIOD_MANAGED_REMOTE_PORT } from '../../../shared/remote-runtime/miod-lifecycle/miod-managed-runtime'
import {
  isRecoverableRemoteRuntimeConnectionError,
  toRemoteRuntimeClientErrorLike
} from '../../../shared/remote-runtime/remote-runtime-client-error-classification'
import { RemoteRuntimeClientError } from '../../../shared/remote-runtime/remote-runtime-client-error'
import {
  getPreferredPairedRuntimeConnection,
  type KnownRuntimeEnvironment
} from '../../../shared/remote-runtime/host-catalog/runtime-environments'
import { verifyRuntimePairingIdentity } from '../../runtime/hosts/identity/runtime-environment-identity-verification'
import type { ServeReadiness } from '../../server/serve-readiness'
import { miodBoundPort } from './miod-managed-bound-port'
import { tunneledMiodPairingCode } from './miod-tunneled-pairing'
import { MiodManagedPairingRepairFailedError } from './miod-managed-pairing-repair-failure'
import { quotePosixShellUnlessPlain } from '../../../shared/shell/launch/shell-argument-quoting'
import { RUNTIME_SERVER_REPLACED_STATUS_CODE } from '../../../shared/remote-runtime/host-status/runtime-host-status'

/** Unreachable proves no identity; unpaired is a refusal sealed by the pinned server key. */
export type MiodTunnelIdentity =
  | { verdict: 'verified' }
  /** `sealed`: the pinned key's handshake itself refused (close 4001/4003), not a guess from an odd answer. */
  | { verdict: 'foreign' | 'unreachable' | 'unpaired'; detail: string; sealed?: true }

export const MIOD_IDENTITY_MISMATCH_CODE = 'miod_identity_mismatch'

/** `foreign-port`: another process answered; `replaced-server`: the host's own slot serves another key. */
export type MiodIdentityMismatchKind = 'foreign-port' | 'replaced-server'

export class MiodManagedIdentityError extends Error {
  readonly code = MIOD_IDENTITY_MISMATCH_CODE
  private constructor(
    readonly kind: MiodIdentityMismatchKind,
    explanation: string,
    detail: string,
    /** A sealed refusal, not a catch-all `foreign` answer a restart can produce. */
    readonly sealed = false,
    /** A pinned WSL host's server now holds another key; already WSL-worded, never wrapped twice. */
    readonly wslHostKeyChanged = false
  ) {
    super(`${MIOD_IDENTITY_MISMATCH_CODE}: ${explanation}: ${detail}`)
    this.name = 'MiodManagedIdentityError'
  }

  static foreignPort(remotePort: number, detail: string, sealed = false): MiodManagedIdentityError {
    return new MiodManagedIdentityError(
      'foreign-port',
      `the server on remote port ${remotePort} is not this host’s Mio server ` +
        '(another Mio may be using that port)',
      detail,
      sealed
    )
  }

  /** SSH access alone can't re-pin a different server key, so only the user can re-pair. */
  static replacedServer(
    environment: { id: string; name: string },
    detail: string
  ): MiodManagedIdentityError {
    const environmentName = environment.name
    // Why the id: a name is free text, so pasting it into a shell could expand or pick another server.
    const selector = quotePosixShellUnlessPlain(environment.id)
    return new MiodManagedIdentityError(
      'replaced-server',
      `${environmentName} is not the Mio server this desktop paired with (Mio now connects ` +
        'to the host as a different SSH user, or the server was reinstalled), so reconnecting ' +
        `won’t restore access. To pair with the host’s current server, open the ⋯ menu on ` +
        `${environmentName} in Settings › Remote Mio Servers and choose Forget… (or run ` +
        `\`mio environment forget --environment ${selector} --yes\`), then click ` +
        'Connect on the SSH host',
      detail
    )
  }

  /** A WSL host's distro serves another key under its own account (#49180); keeps the refusal's kind. */
  static wslHostServer(
    distro: string,
    refused: MiodManagedIdentityError
  ): MiodManagedIdentityError {
    if (refused.wslHostKeyChanged) {
      return refused
    }
    const detail = refused.message.replace(`${MIOD_IDENTITY_MISMATCH_CODE}: `, '')
    return new MiodManagedIdentityError(
      refused.kind,
      wslHostServerExplanation(distro),
      detail,
      refused.sealed
    )
  }

  /** A pinned WSL host refused by a server whose account holds another key: sealed, it ends retries. */
  static wslHostKeyChanged(distro: string, detail: string): MiodManagedIdentityError {
    return new MiodManagedIdentityError(
      'foreign-port',
      wslHostServerExplanation(distro),
      detail,
      true,
      true
    )
  }
}

function wslHostServerExplanation(distro: string): string {
  return (
    `the Mio server in ${distro} is not the one this desktop paired with (it was ` +
    'reinstalled or its identity was reset), so reconnecting won’t restore access. Remove ' +
    'the WSL host and add it again'
  )
}

/** The refusal `wslHostKeyChanged` builds: this host's paired server no longer exists. */
export function isWslHostKeyChangedRefusal(error: unknown): error is MiodManagedIdentityError {
  return error instanceof MiodManagedIdentityError && error.wslHostKeyChanged
}

/** Status code of a refusal automatic retries can't clear (the pairing must change); null otherwise. */
export function managedMiodRefusalNeedingUserCode(error: unknown): string | null {
  if (error instanceof MiodManagedIdentityError && error.kind === 'replaced-server') {
    return RUNTIME_SERVER_REPLACED_STATUS_CODE
  }
  return error instanceof MiodManagedPairingRepairFailedError ? 'unauthorized' : null
}

export const MIOD_PAIRING_REJECTED_CODE = 'miod_pairing_rejected'

export class MiodManagedPairingRejectedError extends Error {
  readonly code = MIOD_PAIRING_REJECTED_CODE
  constructor(detail: string) {
    super(
      `${MIOD_PAIRING_REJECTED_CODE}: this host’s Mio server no longer accepts ` +
        `this desktop's pairing (its saved devices were reset, or this desktop was removed ` +
        `there), so reconnecting alone won't restore access: ${detail}`
    )
    this.name = 'MiodManagedPairingRejectedError'
  }
}

export function miodIdentityRefusal(
  remotePort: number,
  identity: Exclude<MiodTunnelIdentity, { verdict: 'verified' }>
): Error {
  return identity.verdict === 'unpaired'
    ? new MiodManagedPairingRejectedError(identity.detail)
    : MiodManagedIdentityError.foreignPort(remotePort, identity.detail, identity.sealed === true)
}

// Key rejection closes the socket instead of returning a status reply.
const FOREIGN_CLOSE_CODES = new Set([4001, 4003])

export function classifyMiodTunnelIdentityFailure(error: unknown): MiodTunnelIdentity {
  const detail = error instanceof Error ? error.message : String(error)
  // Only sealed access-grant refusals prove the pinned server answered.
  if (
    error instanceof RemoteRuntimeClientError &&
    error.code === 'unauthorized' &&
    error.pairingStage === 'access-grant'
  ) {
    return { verdict: 'unpaired', detail }
  }
  if (error instanceof RemoteRuntimeClientError && FOREIGN_CLOSE_CODES.has(error.closeCode ?? 0)) {
    return { verdict: 'foreign', detail, sealed: true }
  }
  return isRecoverableRemoteRuntimeConnectionError(toRemoteRuntimeClientErrorLike(error))
    ? { verdict: 'unreachable', detail }
    : { verdict: 'foreign', detail }
}

export async function verifyMiodPairingIdentity(
  connection: PairedRuntimeConnection,
  expected: Pick<KnownRuntimeEnvironment, 'runtimeId' | 'pairedDeviceId'>
): Promise<MiodTunnelIdentity> {
  try {
    await verifyRuntimePairingIdentity(connection, expected)
    return { verdict: 'verified' }
  } catch (error) {
    return classifyMiodTunnelIdentityFailure(error)
  }
}

export function verifyManagedMiodTunnelIdentity(
  environment: KnownRuntimeEnvironment
): Promise<MiodTunnelIdentity> {
  if (!environment.miodDeployment) {
    return Promise.resolve({ verdict: 'verified' })
  }
  // Runtime/device IDs can change or become stale; pinned-key handshake and token acceptance prove identity.
  return verifyMiodPairingIdentity(getPreferredPairedRuntimeConnection(environment), {
    runtimeId: null
  })
}

/** Fresh deploys have no saved pairing; reread readiness after foreign answers to follow port changes. */
export function deployedMiodTunnelChecks(
  initial: ServeReadiness,
  rereadReadiness: () => Promise<ServeReadiness>
) {
  let readiness = initial
  let verified = false
  return {
    verifiedReadiness: () => {
      // Existing tunnels may survive a temporarily unreachable server. First pairing needs proof.
      if (!verified) {
        throw new Error('Mio Server did not answer through the SSH tunnel.')
      }
      return readiness
    },
    remotePort: miodBoundPort(initial) ?? MIOD_MANAGED_REMOTE_PORT,
    rereadRemotePort: async () => {
      readiness = await rereadReadiness()
      return miodBoundPort(readiness) ?? MIOD_MANAGED_REMOTE_PORT
    },
    verify: async (localPort: number): Promise<MiodTunnelIdentity> => {
      const pairing = parsePairingCode(tunneledMiodPairingCode(readiness, localPort))
      if (!pairing) {
        return {
          verdict: 'foreign',
          detail: 'This host’s Mio server published an invalid pairing.'
        }
      }
      const identity = await verifyMiodPairingIdentity(pairedRuntimeConnectionFromOffer(pairing), {
        runtimeId: readiness.runtimeId || null
      })
      verified = identity.verdict === 'verified'
      return identity
    }
  }
}
