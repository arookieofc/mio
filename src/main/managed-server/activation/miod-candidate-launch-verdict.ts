import { evaluateMiodActivation, type MiodActivationVerdict } from './miod-activation-gate'
import { miodActivationTransactionRoot } from './miod-activation-transaction'
import type { MiodReadinessParse } from '../install/miod-remote-launch'
import {
  launchMiodAndAwaitReadiness,
  type MiodRemoteExecTarget
} from '../install/miod-remote-runtime-control'
import { isUnconfirmedSshCommandTermination } from '../../ssh/remote-exec/remote-exec-command'

type CandidateLaunchTarget = Parameters<typeof launchMiodAndAwaitReadiness>[0] &
  MiodRemoteExecTarget & {
    remoteHome: string
    nodePath: string
    userDataDir: string
    bindHost: string
    port: number
  }

/** Rethrow unconfirmed SSH cleanup: it provides no candidate evidence and must never mean rejection. */
export async function launchAndJudgeMiodSlot(
  options: CandidateLaunchTarget,
  slot: { remoteInstallDir: string; fullVersion: string; buildHash: string }
): Promise<{ verdict: MiodActivationVerdict; launchError: unknown }> {
  let parsed: MiodReadinessParse | null = null
  let launchError: unknown
  try {
    parsed = await launchMiodAndAwaitReadiness(options, {
      remoteInstallDir: slot.remoteInstallDir,
      nodePath: options.nodePath,
      fullVersion: slot.fullVersion,
      userDataDir: options.userDataDir,
      bindHost: options.bindHost,
      port: options.port,
      activationRoot: miodActivationTransactionRoot(options.host, options.remoteHome)
    })
  } catch (error) {
    if (isUnconfirmedSshCommandTermination(error)) {
      throw error
    }
    launchError = error
  }
  const verdict = evaluateMiodActivation(parsed?.state === 'ready' ? parsed.readiness : null, {
    buildHash: slot.buildHash,
    fullVersion: slot.fullVersion
  })
  return { verdict, launchError }
}
