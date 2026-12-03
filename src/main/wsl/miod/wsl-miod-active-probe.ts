/**
 * WSL reads an active slot's liveness, readiness and pid in one guest command; SSH keeps
 * `probeActiveMiodReadiness`'s separate reads. The answers are judged exactly as those are.
 */
import type { MiodHostTarget } from '../../managed-server/install/miod-host-transport'
import type { MiodRemoteContext } from '../../managed-server/install/miod-remote-context'
import { miodLivenessProbeCommand } from '../../managed-server/install/miod-remote-launch'
import { readMiodReadinessNowCommand } from '../../managed-server/install/miod-remote-readiness-wait'
import { execMiodRemote } from '../../managed-server/install/miod-remote-runtime-control'
import { MIOD_PID_FILENAME } from '../../managed-server/install/miod-remote-host-support'
import { managedMiodInstallDir } from '../../managed-server/lifecycle/miod-managed-runtime-context'
import {
  activeMiodReadinessFromOutput,
  assertActiveMiodLive,
  MiodActiveReadinessError
} from '../../managed-server/activation/miod-active-readiness'
import { computeLocalMiodBuildHash } from '../../managed-server/install/miod-local-build-hash'
import type { ServeReadiness } from '../../server/serve-readiness'
import { quotePosixShell } from '../../../shared/shell/launch/shell-argument-quoting'
import { MIOD_WSL_HOST_ENV } from '../../../shared/remote-runtime/serve-supervisor/miod-server-launch-env'
import { execCommand } from '../../ssh/remote-exec/remote-exec-command'
import { joinRemotePath } from '../../ssh/remote-host/ssh-remote-platform'

const SECTION_END = '__MIO_WSL_ACTIVE_PROBE_END__'
const WSL_HOST_LAUNCH = '__MIO_WSL_HOST_LAUNCH__'
const OTHER_LAUNCH = '__MIO_OTHER_LAUNCH__'

/**
 * How the serving miod was started: by a WSL host (it carries the marker), some other way
 * (usually an SSH host pointed at the distro, #43632), or unknown when its environment is unreadable.
 */
export type WslMiodLaunchMode = 'wsl-host' | 'other' | 'unknown'

type WslContext = MiodRemoteContext<MiodHostTarget>

function pidFile(context: WslContext, fullVersion: string): string {
  return quotePosixShell(
    joinRemotePath(context.host, managedMiodInstallDir(context, fullVersion), MIOD_PID_FILENAME)
  )
}

function pidCommand(context: WslContext, fullVersion: string): string {
  return `cat ${pidFile(context, fullVersion)} 2>/dev/null || true`
}

/**
 * The readiness file says nothing of the launch, so read the process's own environment. An
 * unreadable or empty one (another user's process, a kernel thread) prints nothing: unknown.
 */
function launchModeCommand(context: WslContext, fullVersion: string): string {
  return (
    `miod_lp=$(cat ${pidFile(context, fullVersion)} 2>/dev/null); case "$miod_lp" in "" | *[!0-9]*) ;; ` +
    `*) miod_le=$(tr '\\0' '\\n' 2>/dev/null < "/proc/$miod_lp/environ"); ` +
    `if [ -n "$miod_le" ]; then if printf '%s\\n' "$miod_le" | ` +
    `grep -qx ${quotePosixShell(`${MIOD_WSL_HOST_ENV}=1`)}; then echo ${WSL_HOST_LAUNCH}; ` +
    `else echo ${OTHER_LAUNCH}; fi; fi;; esac`
  )
}

function parseLaunchMode(output: string): WslMiodLaunchMode {
  // A pid file without its newline runs the pid and the answer together.
  return output.includes(WSL_HOST_LAUNCH)
    ? 'wsl-host'
    : output.includes(OTHER_LAUNCH)
      ? 'other'
      : 'unknown'
}

function parsePid(output: string): number | null {
  const pid = Number.parseInt(output, 10)
  return Number.isSafeInteger(pid) && pid > 0 ? pid : null
}

export async function readWslMiodPid(
  context: WslContext,
  fullVersion: string,
  signal?: AbortSignal
): Promise<number | null> {
  return parsePid(
    await execCommand(context.connection, pidCommand(context, fullVersion), { signal })
  )
}

/** Each section ends with a marker on its own line; the newline before it is the probe's own. */
export function wslMiodActiveProbeCommand(context: WslContext, fullVersion: string): string {
  const installDir = managedMiodInstallDir(context, fullVersion)
  const end = `printf '\\n%s\\n' ${SECTION_END}`
  return [
    miodLivenessProbeCommand(context.host, installDir),
    end,
    readMiodReadinessNowCommand(context.host, installDir),
    end,
    pidCommand(context, fullVersion),
    // Same section as the pid: parsePid reads only its first number.
    launchModeCommand(context, fullVersion)
  ].join('\n')
}

export async function probeWslActiveMiod(
  context: WslContext,
  localMiodDir: string,
  fullVersion: string,
  signal?: AbortSignal
): Promise<{ readiness: ServeReadiness; pid: number | null; launch: WslMiodLaunchMode }> {
  const output = await execMiodRemote(
    { conn: context.connection, host: context.host, signal },
    wslMiodActiveProbeCommand(context, fullVersion)
  )
  const sections = output.split(`\n${SECTION_END}\n`)
  if (sections.length !== 3) {
    throw new MiodActiveReadinessError(
      'unverifiable',
      `miod ${fullVersion} process state is unverifiable.`
    )
  }
  const [liveness = '', readiness = '', pid = ''] = sections
  const expectation = { buildHash: computeLocalMiodBuildHash(localMiodDir), fullVersion }
  assertActiveMiodLive(liveness, expectation)
  return {
    readiness: activeMiodReadinessFromOutput(context.host, readiness, expectation),
    pid: parsePid(pid),
    launch: parseLaunchMode(pid)
  }
}
