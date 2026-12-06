import { readFile, stat } from 'node:fs/promises'
import { isAbsolute, join } from 'node:path'
import { getAppEnvironment, hasAppEnvironment } from '../../../shared/app-lifecycle/app-environment'
import {
  CODEX_NIUBASH_BUNDLE,
  CODEX_NIUBASH_ENV
} from '../../../shared/agent-launch/startup/codex-niubash-bundle'
import { overlayEnvironmentVariables } from '../../../shared/shell/launch/environment-overlay'
import {
  compareAppVersions,
  isValidAppVersion
} from '../../../shared/app-lifecycle/identity/app-version'
import type { StructuredAgentResolutionOperation } from '../../native-chat/agent-launch/structured-agent-command-resolution'
import { readCodexCliVersion } from '../structured/launch/codex-cli-installation-error'
import { resolveNiubashPath } from '../../niubash'

/** Only the execution host's packaged runtime can supply the variant. */
export async function resolveBundledNiubashCodex(
  env: NodeJS.ProcessEnv = process.env
): Promise<{ command: string; env: Record<string, string>; version: string } | null> {
  if (process.platform !== 'win32' || process.arch !== 'x64' || !hasAppEnvironment()) {
    return null
  }
  const app = getAppEnvironment()
  if (!app.isPackaged() || !isAbsolute(app.getAppPath())) {
    return null
  }
  const directory = join(app.getAppPath(), CODEX_NIUBASH_BUNDLE)
  const command = join(directory, 'bin', 'codex.exe')
  if (!(await stat(command).catch(() => null))?.isFile()) {
    return null
  }
  const receipt: unknown = await readFile(join(directory, 'mio-build.json'), 'utf8')
    .then(JSON.parse)
    .catch(() => null)
  const version =
    receipt && typeof receipt === 'object' && 'version' in receipt ? receipt.version : null
  if (typeof version !== 'string' || !isValidAppVersion(version)) {
    return null
  }
  const niubash = await resolveNiubashPath({ env })
  return niubash ? { command, env: { [CODEX_NIUBASH_ENV]: niubash }, version } : null
}

/** An explicit command always keeps the user's chosen runtime. */
export async function withBundledNiubashCodex<
  T extends {
    command: string
    configuredProgram?: string
    prefixArgs: readonly string[]
  }
>(command: T, env: NodeJS.ProcessEnv | undefined, operation?: StructuredAgentResolutionOperation) {
  let bundled =
    !command.configuredProgram && !command.prefixArgs.length
      ? await resolveBundledNiubashCodex(env)
      : null
  if (bundled && isAbsolute(command.command)) {
    const { version } = await readCodexCliVersion({ program: command.command, env, operation })
    // A newer installed CLI may already have upgraded this account's on-disk state.
    if (!version || compareAppVersions(version, bundled.version) > 0) {
      bundled = null
    }
  }
  return {
    ...command,
    ...(bundled ? { command: bundled.command, niubashEnv: bundled.env } : {}),
    environment: bundled
      ? overlayEnvironmentVariables(env ?? process.env, bundled.env, process.platform)
      : env
  }
}
