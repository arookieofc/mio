import { randomUUID } from 'node:crypto'
import { access, chmod, mkdir, readFile, readdir, rename, rm } from 'node:fs/promises'
import { join } from 'node:path'
import {
  MIOD_CLI_ENTRY_FILENAME,
  MIOD_WINDOWS_CLI_LAUNCHER_FILENAME
} from '../../../shared/remote-runtime/miod-distribution/miod-artifacts'
import { nodeFileContentsEqual } from '../../../shared/file-content/node-file-content-equality'
import { buildUnixCliLauncher } from '../../cli/launchers/cli-dev-launcher'
import { writeFileAtomically } from '../../filesystem/atomic-file-publication'
import { resolveMiodInstallRoot, resolveUserDataPath } from '../host-runtime/miod-app-paths'

// The native Windows launcher selects server mode when this sibling config exists.
export const MIOD_WINDOWS_CLI_LAUNCHER_CONFIG_FILENAME = 'mio-launcher.cfg'
const RETIRED_LAUNCHER_SUFFIX = '.retired'

let launcherPath: string | null = null

export function getMiodCliLauncherPath(): string | null {
  return launcherPath
}

export async function prepareMiodCliLauncher(): Promise<void> {
  launcherPath = null
  const installRoot = resolveMiodInstallRoot()
  const entry = join(installRoot, ...MIOD_CLI_ENTRY_FILENAME.split('/'))
  // Older slots and source-only runs may lack the CLI.
  const entryExists = await access(entry).then(
    () => true,
    () => false
  )
  if (!entryExists) {
    return
  }
  const userDataPath = resolveUserDataPath()
  const binDir = join(userDataPath, 'cli', 'bin')
  if (process.platform === 'win32') {
    launcherPath = await prepareWindowsLauncher(installRoot, entry, userDataPath, binDir)
    return
  }
  const script = buildUnixCliLauncher(process.execPath, entry, userDataPath, 'node')
  await mkdir(binDir, { recursive: true })
  const path = join(binDir, 'mio')
  const current = await readFile(path, 'utf8').catch(() => null)
  if (current !== script) {
    writeFileAtomically(path, script, { mode: 0o700 })
  }
  await chmod(path, 0o700)
  launcherPath = path
}

export function buildWindowsCliLauncherConfig(
  nodePath: string,
  cliEntryPath: string,
  userDataPath: string
): string {
  return `node=${nodePath}\ncli=${cliEntryPath}\nuser-data=${userDataPath}\n`
}

/** Native exe preserves arguments that cmd.exe reparses through batch %*. */
async function prepareWindowsLauncher(
  installRoot: string,
  entry: string,
  userDataPath: string,
  binDir: string
): Promise<string | null> {
  const source = join(installRoot, ...MIOD_WINDOWS_CLI_LAUNCHER_FILENAME.split('/'))
  const sourceExists = await access(source).then(
    () => true,
    () => false
  )
  if (!sourceExists) {
    return null
  }
  const path = join(binDir, 'mio.exe')
  await mkdir(binDir, { recursive: true })
  await removeRetiredLaunchers(binDir)
  const binary = await readFile(source)
  if (!(await nodeFileContentsEqual(path, binary).catch(() => false))) {
    try {
      writeFileAtomically(path, binary)
    } catch {
      // Windows locks running images against overwrite but allows retirement by rename.
      await rename(path, `${path}.${randomUUID()}${RETIRED_LAUNCHER_SUFFIX}`)
      writeFileAtomically(path, binary)
    }
  }
  const configPath = join(binDir, MIOD_WINDOWS_CLI_LAUNCHER_CONFIG_FILENAME)
  const config = buildWindowsCliLauncherConfig(process.execPath, entry, userDataPath)
  if ((await readFile(configPath, 'utf8').catch(() => null)) !== config) {
    writeFileAtomically(configPath, config)
  }
  return path
}

async function removeRetiredLaunchers(binDir: string): Promise<void> {
  const names = await readdir(binDir).catch(() => [])
  await Promise.all(
    names
      .filter((name) => name.startsWith('mio.exe.') && name.endsWith(RETIRED_LAUNCHER_SUFFIX))
      // Running retired images remain until a later cleanup.
      .map((name) => rm(join(binDir, name), { force: true }).catch(() => {}))
  )
}
