import {
  CLAUDE_INJECTED_CONFIG_DIR_ENV,
  CLAUDE_PROFILE_POINTER_ENV
} from '../../../shared/agent-accounts/claude/claude-profile-routing'
import { MIO_HERMES_STARTUP_QUERY_ENV } from '../../../shared/agent-launch/startup/hermes-startup-query'
import { addWslEnvKeys } from '../../../shared/shell/wsl/wsl-env'
import { parseWslPath } from '../../wsl/filesystem/unc-path-access'
import { isHostCodexHomeForWsl, isWslCodexHomeForHost } from './codex-home-wsl-env'

export function prepareWindowsPtyAgentEnvironment({
  env,
  isWslShell,
  launchWslDistro,
  hasExplicitKittyWindowId,
  onInferredWslDistro
}: {
  env: Record<string, string>
  isWslShell: boolean
  launchWslDistro?: string | null
  hasExplicitKittyWindowId: boolean
  onInferredWslDistro: (distro: string) => void
}): void {
  const guestHome = env.CODEX_HOME ? parseWslPath(env.CODEX_HOME) : null
  if (!isWslShell) {
    // A Windows shell cannot use guest paths, including the alias used to restore CODEX_HOME.
    if (guestHome || isWslCodexHomeForHost(env.CODEX_HOME)) {
      delete env.CODEX_HOME
      delete env.MIO_CODEX_HOME
    }
    return
  }

  if (guestHome && (!launchWslDistro || launchWslDistro === guestHome.distro)) {
    env.CODEX_HOME = guestHome.linuxPath
    env.MIO_CODEX_HOME = guestHome.linuxPath
    addWslEnvKeys(env, ['CODEX_HOME', 'MIO_CODEX_HOME'])
    if (!launchWslDistro) {
      onInferredWslDistro(guestHome.distro)
    }
  } else if (guestHome || isHostCodexHomeForWsl(env.CODEX_HOME)) {
    delete env.CODEX_HOME
    delete env.MIO_CODEX_HOME
  } else if (env.CODEX_HOME) {
    addWslEnvKeys(env, ['CODEX_HOME', 'MIO_CODEX_HOME'])
  }
  if (env.CLAUDE_CONFIG_DIR) {
    addWslEnvKeys(env, ['CLAUDE_CONFIG_DIR'])
  }
  if (env[CLAUDE_PROFILE_POINTER_ENV]) {
    addWslEnvKeys(env, [CLAUDE_PROFILE_POINTER_ENV, CLAUDE_INJECTED_CONFIG_DIR_ENV])
  }
  if (env[MIO_HERMES_STARTUP_QUERY_ENV] !== undefined) {
    addWslEnvKeys(env, [MIO_HERMES_STARTUP_QUERY_ENV])
  }
  if (hasExplicitKittyWindowId && env.KITTY_WINDOW_ID !== undefined) {
    addWslEnvKeys(env, ['KITTY_WINDOW_ID/u'])
  }
}
