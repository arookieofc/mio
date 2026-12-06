import type { AgentLaunchRuntime } from '../../../../shared/agent-launch/startup/agent-launch-runtime'
import { isWslUncPath } from '../../../../shared/file-access/wsl-paths'
import { overlayEnvironmentVariables } from '../../../../shared/shell/launch/environment-overlay'
import { isWslShellName } from '../../../../shared/shell/launch/local-windows-terminal-runtime'
import { resolveTerminalStartupCwd } from '../../../../shared/shell/launch/terminal-startup-cwd'
import { resolveWindowsAgentNiubashEnv } from '../../../agent-launch/windows-agent-niubash-env'
import { resolvePlainTerminalPtyOptions } from '../../../workspaces/execution-host/local-project-runtime-resolution'
import type { RuntimeStore } from '../../construction/runtime-store-contract'
import type { TerminalWorkspaceLaunchScope } from '../../orchestration/terminal-authority/structured-sessions/runtime-legacy-worker-terminal-recovery-types'
import { agentLaunchPlatformForScope } from './agent-launch-scope-runtime'
import type { TerminalCreateOptions } from './terminal-create-options'

export async function applyWindowsAgentNiubash(
  launch: TerminalCreateOptions,
  workspace: TerminalWorkspaceLaunchScope,
  store: RuntimeStore,
  runtime: AgentLaunchRuntime | undefined
): Promise<TerminalCreateOptions> {
  if (
    process.platform !== 'win32' ||
    workspace.connectionId ||
    !launch.launchAgent ||
    isWslUncPath(resolveTerminalStartupCwd(workspace.path, launch.cwd) ?? workspace.path) ||
    (runtime?.platform ?? agentLaunchPlatformForScope(store, workspace)) !== 'win32'
  ) {
    return launch
  }
  const pty =
    runtime?.pty ??
    resolvePlainTerminalPtyOptions(
      store,
      store.getSettings(),
      workspace.id,
      launch.shellOverride,
      workspace,
      launch.tabId
    )
  if (isWslShellName(pty.shellOverride)) {
    return launch
  }
  const shellEnv = await resolveWindowsAgentNiubashEnv(
    launch.launchAgent,
    overlayEnvironmentVariables(process.env, launch.env, 'win32'),
    launch.env
  )
  return shellEnv
    ? { ...launch, env: overlayEnvironmentVariables(launch.env ?? {}, shellEnv, 'win32') }
    : launch
}
