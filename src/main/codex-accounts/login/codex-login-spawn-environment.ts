// Codex login environment specifics: the host spawn spelling per platform, and the WSL check that
// the CLI exists before a login starts in the distro.
import type { WindowsHostInteractiveLoginSpawn } from '../../providers/shell-launch/windows/windows-interactive-login-spawn'
import { buildWindowsHostInteractiveLoginSpawn } from '../../providers/shell-launch/windows/windows-interactive-login-spawn'
import { withCliRuntimeOnPath } from '../../../shared/shell/command-resolution/node-cli-command-resolution'
import { resolveCodexCommand } from '../../codex-cli/command'
import { getSpawnArgsForWindows } from '../../../shared/shell/launch/windows-batch-spawn'
import { runWslProcess } from '../../wsl/execution/wsl-runner'
import {
  buildWslCodexAvailabilityScript,
  WSL_CODEX_AVAILABILITY_TIMEOUT_MS
} from '../../codex-cli/wsl-codex-command'

export function createHostLoginSpawn(
  managedHomePath: string,
  deviceAuth: boolean
): {
  command: string
  args: string[]
  env: NodeJS.ProcessEnv
  codexCommand: string
  interactiveLogin: WindowsHostInteractiveLoginSpawn | null
} {
  const codexCommand = resolveCodexCommand()
  const loginArgs = deviceAuth ? ['login', '--device-auth'] : ['login']
  // Windows login needs a console to read paste-code and device-auth prompts.
  const interactiveLogin =
    process.platform === 'win32'
      ? buildWindowsHostInteractiveLoginSpawn(codexCommand, loginArgs)
      : null
  const { spawnCmd, spawnArgs } = interactiveLogin
    ? { spawnCmd: interactiveLogin.command, spawnArgs: interactiveLogin.args }
    : getSpawnArgsForWindows(codexCommand, loginArgs)
  return {
    command: spawnCmd,
    args: spawnArgs,
    env: withCliRuntimeOnPath(codexCommand, { ...process.env, CODEX_HOME: managedHomePath }),
    codexCommand,
    interactiveLogin
  }
}

export async function assertWslCodexCliAvailable(wslInfo: {
  distro: string
  linuxPath: string
}): Promise<void> {
  // Include the login PATH so nvm-installed CLIs can be found.
  const result = await runWslProcess({
    distro: wslInfo.distro,
    loginPath: 'preferred',
    script: buildWslCodexAvailabilityScript(),
    // POSIX command lookup; declared because the payload is opaque here.
    shell: 'sh',
    timeoutMs: WSL_CODEX_AVAILABILITY_TIMEOUT_MS
  })
  if (result.code !== 0 && !result.environmentResolved) {
    // An unresolved login environment cannot prove the CLI is absent (#9725).
    throw new Error('Could not check the Codex CLI in WSL. Try again.')
  }
  if (result.code !== 0 || result.timedOut) {
    throw new Error(
      `Codex CLI is not available in WSL ${wslInfo.distro}. Install Codex in that distro or switch Account location to Windows.`,
      { cause: new Error(result.stderr.trim() || `codex lookup exited with ${result.code}`) }
    )
  }
}
