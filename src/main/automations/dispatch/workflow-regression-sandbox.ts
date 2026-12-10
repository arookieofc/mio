import { dirname, isAbsolute } from 'node:path'
import { windowsSystem32Binary } from '@mio/process-host/windows-system-binary'
import { findHostProgram } from '../../acp/launch/acp-launch-command'
import { managedAgentCommand } from '../../managed-agent-cli/managed-agent-cli-registry'

export async function regressionSandboxInvocation(command: string, cwd: string) {
  const shell =
    process.platform === 'win32'
      ? [windowsSystem32Binary('cmd.exe'), '/d', '/s', '/c', command]
      : ['/bin/sh', '-c', command]
  // The check needs the user's toolchain, not credentials inherited by the Mio server.
  const env = Object.fromEntries(
    Object.entries(process.env).filter(
      (entry): entry is [string, string] =>
        entry[1] !== undefined &&
        /^(path|pathext|systemroot|windir|comspec|programfiles(?:\(x86\))?|programdata|userprofile|appdata|localappdata|home|homedrive|homepath|temp|tmp|tmpdir|lang|lc_\w+|cargo_home|rustup_home|java_home|go(?:root|path)|dotnet_root)$/i.test(
          entry[0]
        )
    )
  )
  const program = (await findHostProgram('codex', env, [])) ?? managedAgentCommand('codex')
  if (!program || !isAbsolute(program)) {
    throw new Error('Mio could not find the Codex CLI workspace sandbox for this regression check.')
  }
  return {
    program,
    args: ['sandbox', '--permission-profile', ':workspace', '--cd', cwd, '--', ...shell],
    cwd: dirname(process.execPath),
    env,
    windowsVerbatimArguments: false
  }
}
