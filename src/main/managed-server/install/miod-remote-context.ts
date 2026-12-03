import type { NodeRuntimeTarget } from '../../../shared/node-runtime/node-runtime-pin'
import type { SshTarget } from '../../../shared/remote-runtime/ssh/ssh-types'
import type { MiodActivationRecord } from '../activation/miod-activation-record'
import { readMiodActivationRecord } from '../activation/miod-activation-record-store'
import { resolveMiodRuntimeTarget } from '../lifecycle/miod-runtime-target'
import { LINUX_LIBC_FIRST_PROBE } from '../../node-runtime/linux-libc-probe'
import { execCommand } from '../../ssh/remote-exec/remote-exec-command'
import { prepareWindowsMiodHost } from '../host-state/miod-windows-host-preparation'
import {
  isWslMiodHostTarget,
  type MiodHostTarget,
  type MiodHostTransport
} from './miod-host-transport'
import {
  decideMiodMachineHome,
  miodMachineDataRoot,
  miodMachineHomeDir,
  miodMachineHomeProbeCommand,
  miodMachineOwnershipUnresolvedMessage,
  parseMiodMachineHomeProbe
} from '../host-state/miod-machine-home'
import {
  miodMachineClaimCommand,
  readMiodMachineClaimAnswer
} from '../host-state/miod-machine-claim-command'
import { execMiodRemote, type MiodRemoteExecTarget } from './miod-remote-runtime-control'
import { readRemoteHomeCommand } from '../../ssh/remote-exec/ssh-remote-commands'
import { quotePosixShell } from '../../../shared/shell/launch/shell-argument-quoting'
import {
  isWindowsRemoteHost,
  joinRemotePath,
  normalizeRemoteHome,
  validateRemoteHome,
  type RemoteHostPlatform
} from '../../ssh/remote-host/ssh-remote-platform'
import { detectRemoteHostPlatform } from '../../ssh/remote-host/ssh-remote-platform-detection'
import { MiodHostUnsupportedError } from '../../miod/diagnostics/miod-host-unavailable'
import { rememberSshHostPlatform } from '../../ssh/remote-host/ssh-host-platform-memo'

/** Default SSH generic retains compatibility with lifecycle consumers requiring SSH-only fields. */
export type MiodRemoteContext<Target extends MiodHostTarget = SshTarget> = {
  activationRecord: MiodActivationRecord
  /** Select a compatible runtime when host glibc is below the default pin's floor. */
  serverTarget: NodeRuntimeTarget
  connection: MiodHostTransport
  host: RemoteHostPlatform
  /** Login or machine-specific home for shared-home isolation; userDataDir must follow the same owner. */
  remoteHome: string
  target: Target
  userDataDir: string
}

export async function resolveMiodRemoteContext<Target extends MiodHostTarget = SshTarget>(
  target: Target,
  connection: MiodHostTransport,
  signal?: AbortSignal,
  detectedHost?: RemoteHostPlatform,
  /**
   * Facts the caller already read on this host. `loginHome` serves only login-home placement;
   * `firstLibcProbeOutput` answers the libc probe's first command, whose fallbacks still run.
   */
  known: {
    loginHome?: string
    firstLibcProbeOutput?: string
    /** Replaces the plain activation record read; WSL reads its connect snapshot here. */
    readActivationRecord?: (
      target: MiodRemoteExecTarget & { remoteHome: string; userDataDir: string }
    ) => Promise<MiodActivationRecord>
  } = {}
): Promise<MiodRemoteContext<Target>> {
  const host = detectedHost ?? (await detectRemoteHostPlatform(connection, { signal }))
  if (!host) {
    throw new MiodHostUnsupportedError(
      isWslMiodHostTarget(target)
        ? 'Mio’s server doesn’t support this WSL distro’s platform. Use an x64 or arm64 Linux distro.'
        : 'Mio’s server doesn’t support this SSH host’s platform.'
    )
  }
  const remote = { conn: connection, host, signal }
  const { miodHome: remoteHome, userDataDir } = await resolveMiodMachineHome(
    remote,
    !isWslMiodHostTarget(target),
    known.loginHome
  )
  let firstLibcProbeOutput = known.firstLibcProbeOutput
  const serverTarget = await resolveMiodRuntimeTarget({
    conn: connection,
    host,
    signal,
    ...(firstLibcProbeOutput === undefined
      ? {}
      : {
          exec: async (command: string) => {
            if (command === LINUX_LIBC_FIRST_PROBE && firstLibcProbeOutput !== undefined) {
              const output = firstLibcProbeOutput
              firstLibcProbeOutput = undefined
              return output
            }
            // The fallbacks run exactly as the default exec would.
            return execCommand(connection, command, { signal })
          }
        })
  })
  if (!isWslMiodHostTarget(target)) {
    rememberSshHostPlatform(target.id, host, serverTarget)
  }
  if (isWindowsRemoteHost(host)) {
    // Prepare pinned Node before even reading activation state on Windows.
    await prepareWindowsMiodHost({
      conn: connection,
      host,
      remoteHome,
      serverTarget,
      signal
    })
  }
  const activationRecord = await (known.readActivationRecord ?? readMiodActivationRecord)({
    ...remote,
    remoteHome,
    userDataDir
  })
  return {
    activationRecord,
    serverTarget,
    connection,
    host,
    remoteHome,
    target,
    userDataDir
  }
}

/** Resolve per-machine state for shared POSIX homes; Windows and WSL retain login-home placement. */
export async function resolveMiodMachineHome(
  remote: MiodRemoteExecTarget,
  keyByMachine: boolean,
  knownLoginHome?: string
): Promise<{ loginHome: string; miodHome: string; userDataDir: string }> {
  const { host } = remote
  if (!keyByMachine || isWindowsRemoteHost(host)) {
    const loginHome = normalizeRemoteHome(
      knownLoginHome ?? (await execMiodRemote(remote, readRemoteHomeCommand(host))),
      host
    )
    if (!validateRemoteHome(loginHome, host)) {
      throw new Error(`Remote home is not a valid path: ${loginHome.slice(0, 100)}`)
    }
    return {
      loginHome,
      miodHome: loginHome,
      userDataDir: joinRemotePath(host, loginHome, '.mio')
    }
  }
  const probe = parseMiodMachineHomeProbe(
    await execMiodRemote(remote, miodMachineHomeProbeCommand(host)),
    host
  )
  const { loginHome } = probe
  let decision = decideMiodMachineHome(probe, host)
  if (decision.kind === 'unresolved') {
    throw new Error(
      miodMachineOwnershipUnresolvedMessage(
        decision.machineKey,
        probe.identity?.hostname ?? null,
        decision.cause
      )
    )
  }
  if (decision.kind === 'claim') {
    const won = readMiodMachineClaimAnswer(
      await execMiodRemote(remote, miodMachineClaimCommand(host, loginHome, decision.machineKey))
    )
    if (won.state !== 'present') {
      throw new Error(won.message)
    }
    decision =
      won.machineKey === decision.machineKey
        ? { kind: 'login-home' }
        : { kind: 'machine-home', machineKey: decision.machineKey }
  }
  if (decision.kind === 'login-home') {
    return {
      loginHome,
      miodHome: loginHome,
      userDataDir: joinRemotePath(host, loginHome, '.mio')
    }
  }
  const miodHome = miodMachineHomeDir(host, loginHome, decision.machineKey)
  await execMiodRemote(remote, `umask 077; mkdir -p ${quotePosixShell(miodHome)}`)
  return {
    loginHome,
    miodHome,
    userDataDir: miodMachineDataRoot(host, loginHome, decision.machineKey)
  }
}
