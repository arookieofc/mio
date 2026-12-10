import { win32 as pathWin32 } from 'node:path'
import { addTerminalHandleToWslEnv } from '../../../shared/shell/wsl/wsl-env'
import { prepareWindowsPtyAgentEnvironment } from '../../pty/shell-startup/windows-pty-agent-environment'
import { isWindowsGitBashShellPath } from '../../pty/shell-startup/git-bash'
import type { LocalPtyLaunchPlan } from './local-pty-launch-plan'
import {
  MIO_CODEX_LAUNCH_PREFLIGHT_CMD_QUOTE_ENV,
  resolveWindowsShellLaunchArgs
} from '../shell-launch/windows/shell-args'
import type { PtySpawnOptions } from '../pty/provider-contract'

export function finalizeWindowsLocalPtySpawnEnvironment(args: {
  spawn: PtySpawnOptions
  plan: LocalPtyLaunchPlan
  env: Record<string, string>
}): void {
  const { spawn, plan, env } = args
  const shellBasename = pathWin32.basename(plan.shellPath).toLowerCase()
  prepareWindowsPtyAgentEnvironment({
    env,
    isWslShell: shellBasename === 'wsl.exe',
    launchWslDistro: plan.launchWslDistro,
    hasExplicitKittyWindowId: spawn.env?.KITTY_WINDOW_ID !== undefined,
    onInferredWslDistro: (distro) => {
      const resolved = resolveWindowsShellLaunchArgs(plan.shellPath, plan.cwd, plan.defaultCwd, {
        distro
      })
      plan.shellArgs = resolved.shellArgs
      plan.effectiveCwd = resolved.effectiveCwd
      plan.validationCwd = resolved.validationCwd
      plan.startupCommandDeliveredInShellArgs = resolved.startupCommandDeliveredInShellArgs === true
    }
  })
  addTerminalHandleToWslEnv(env)

  const codexLaunchPreflightCommand = env.MIO_CODEX_LAUNCH_PREFLIGHT
  if (
    codexLaunchPreflightCommand &&
    (shellBasename === 'cmd.exe' || isWindowsGitBashShellPath(plan.shellPath))
  ) {
    if (shellBasename === 'cmd.exe') {
      // node-pty escapes argv quotes; expand the preflight quote inside cmd.exe instead.
      env[MIO_CODEX_LAUNCH_PREFLIGHT_CMD_QUOTE_ENV] = '"'
    }
    const resolved = resolveWindowsShellLaunchArgs(
      plan.shellPath,
      plan.cwd,
      plan.defaultCwd,
      plan.launchWslContext,
      spawn.command,
      codexLaunchPreflightCommand
    )
    plan.shellArgs = resolved.shellArgs
    plan.effectiveCwd = resolved.effectiveCwd
    plan.validationCwd = resolved.validationCwd
    plan.startupCommandDeliveredInShellArgs = resolved.startupCommandDeliveredInShellArgs === true
  }
}
