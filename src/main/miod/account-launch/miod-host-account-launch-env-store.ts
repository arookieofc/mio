// Persist desktop-pushed account environment so launches before reconnect keep the selected account.
import { randomUUID } from 'node:crypto'
import { readFile, rename, rm, writeFile } from 'node:fs/promises'
import { join } from 'node:path'
import {
  HostAccountLaunchEnvParams,
  type HostAccountLaunchEnv
} from '../../../shared/agent-launch/startup/host-account-launch-env'
import type { MioRuntimeService } from '../../runtime/mio-runtime'
import { isWslHostMiodProcess } from '../../wsl/filesystem/wsl-guest-windows-drive-path'
import { createWslHostClaudeProfileRefresh } from './miod-wsl-host-claude-profile-refresh'

const FILE_NAME = 'host-account-launch-env.json'

export async function readMiodHostAccountLaunchEnv(
  userDataPath: string
): Promise<HostAccountLaunchEnv | null> {
  let raw: string
  try {
    raw = await readFile(join(userDataPath, FILE_NAME), 'utf8')
  } catch {
    return null
  }
  try {
    const parsed = HostAccountLaunchEnvParams.safeParse(JSON.parse(raw))
    return parsed.success ? parsed.data : null
  } catch {
    return null
  }
}

export async function writeMiodHostAccountLaunchEnv(
  userDataPath: string,
  launchEnv: HostAccountLaunchEnv
): Promise<void> {
  const target = join(userDataPath, FILE_NAME)
  const temporary = `${target}.${process.pid}.${randomUUID()}.tmp`
  try {
    await writeFile(temporary, JSON.stringify(launchEnv), { mode: 0o600 })
    await rename(temporary, target)
  } catch (error) {
    await rm(temporary, { force: true }).catch(() => {})
    throw error
  }
}

export async function restoreMiodHostAccountLaunchEnv(
  runtime: Pick<MioRuntimeService, 'restoreHostAccountLaunchEnv'>,
  userDataPath: string,
  isWslHost: () => boolean = isWslHostMiodProcess
): Promise<void> {
  // Why only a WSL host: only there does a desktop push accounts into account folders in this distro.
  const wslHost = isWslHost()
  runtime.restoreHostAccountLaunchEnv(
    await readMiodHostAccountLaunchEnv(userDataPath),
    (launchEnv) => writeMiodHostAccountLaunchEnv(userDataPath, launchEnv),
    wslHost
      ? { expectDesktopPush: true, refreshClaudeProfile: createWslHostClaudeProfileRefresh() }
      : {}
  )
}
