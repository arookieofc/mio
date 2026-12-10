import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { expect, it, vi } from 'vitest'
import { CliInstaller } from '../cli-installer'

it('registers the Windows profile launcher without replacing either executable', async () => {
  const root = await mkdtemp(join(tmpdir(), 'mio-cli-registration-'))
  vi.stubEnv('MIO_CLI_INSTALL_PATH', undefined)
  try {
    const resourcesPath = join(root, 'install')
    const userDataPath = join(root, 'profile')
    const bundled = join(resourcesPath, 'bin', 'mio.exe')
    const launcher = join(userDataPath, 'cli', 'bin', 'mio.exe')
    await mkdir(dirname(bundled), { recursive: true })
    await mkdir(dirname(launcher), { recursive: true })
    await writeFile(bundled, 'bundled binary')
    await writeFile(launcher, 'profile binary')

    let userPath = ''
    const installer = new CliInstaller({
      platform: 'win32',
      isPackaged: true,
      resourcesPath,
      userDataPath,
      launcherPathOverride: launcher,
      userPathReader: async () => ({ state: 'success', value: userPath, expandable: false }),
      userPathWriter: async (value) => {
        userPath = value
      }
    })

    await expect(installer.install()).resolves.toMatchObject({
      commandPath: launcher,
      state: 'installed'
    })
    expect(userPath).toBe(dirname(launcher))
    await installer.remove()

    expect(userPath).toBe('')
    await expect(readFile(bundled, 'utf8')).resolves.toBe('bundled binary')
    await expect(readFile(launcher, 'utf8')).resolves.toBe('profile binary')
  } finally {
    vi.unstubAllEnvs()
    await rm(root, { recursive: true, force: true })
  }
})
