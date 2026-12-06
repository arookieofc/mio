import { mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import path from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import {
  DEFAULT_MAGPIE_GATEWAY_PORT,
  findMagpieBinary,
  readMagpieConfiguredPort,
  resolveMagpieGatewayTarget,
  resolveMagpieSettingsPath
} from './magpie-discovery'

const tempDirs: string[] = []

async function createTempDir(): Promise<string> {
  const dir = await mkdtemp(path.join(tmpdir(), 'magpie-discovery-'))
  tempDirs.push(dir)
  return dir
}

afterEach(async () => {
  await Promise.all(tempDirs.splice(0).map((dir) => rm(dir, { recursive: true, force: true })))
})

describe('magpie-discovery', () => {
  it('resolves platform-specific settings paths cleanly', () => {
    expect(
      resolveMagpieSettingsPath({
        platform: 'win32',
        env: { USERPROFILE: 'C:\\Users\\alice' }
      })
    ).toBe('C:\\Users\\alice\\.config\\magpie\\settings.json')

    expect(
      resolveMagpieSettingsPath({
        platform: 'linux',
        env: { HOME: '/home/alice', XDG_CONFIG_HOME: '/home/alice/.xdg' }
      })
    ).toBe('/home/alice/.xdg/magpie/settings.json')

    expect(
      resolveMagpieSettingsPath({
        platform: 'darwin',
        env: { HOME: '/Users/alice' }
      })
    ).toBe('/Users/alice/.config/magpie/settings.json')
  })

  it('reads configured port and falls back to 3425 on invalid or missing settings', async () => {
    const root = await createTempDir()
    const home = path.join(root, 'home')
    const configDir = path.join(home, '.config', 'magpie')
    await mkdir(configDir, { recursive: true })
    const settingsFile = path.join(configDir, 'settings.json')

    expect(await readMagpieConfiguredPort({ platform: 'win32', homeDir: home })).toBe(
      DEFAULT_MAGPIE_GATEWAY_PORT
    )

    await writeFile(settingsFile, '\uFEFF{"port": 4567}', 'utf8')
    expect(await readMagpieConfiguredPort({ platform: 'win32', homeDir: home })).toBe(4567)
    expect(await resolveMagpieGatewayTarget({ platform: 'win32', homeDir: home })).toEqual({
      port: 4567,
      baseUrl: 'http://127.0.0.1:4567'
    })

    await writeFile(settingsFile, '{"port": 70000}', 'utf8')
    expect(await readMagpieConfiguredPort({ platform: 'win32', homeDir: home })).toBe(
      DEFAULT_MAGPIE_GATEWAY_PORT
    )

    await writeFile(settingsFile, '{bad json', 'utf8')
    expect(await readMagpieConfiguredPort({ platform: 'win32', homeDir: home })).toBe(
      DEFAULT_MAGPIE_GATEWAY_PORT
    )
  })

  it('prefers magpie.com over magpie.exe on Windows even when PATHEXT lists .EXE first', async () => {
    const root = await createTempDir()
    const binDir = path.join(root, 'bin')
    await mkdir(binDir, { recursive: true })
    const comFile = path.join(binDir, 'magpie.com')
    const exeFile = path.join(binDir, 'magpie.exe')
    await writeFile(exeFile, '')
    await writeFile(comFile, '')

    const resolved = await findMagpieBinary({
      platform: 'win32',
      cwd: root,
      homeDir: root,
      env: {
        PATH: binDir,
        PATHEXT: '.EXE;.CMD;.BAT;.COM',
        LOCALAPPDATA: path.join(root, 'empty-local')
      }
    })
    expect(resolved?.toLowerCase()).toBe(comFile.toLowerCase())
  })

  it('falls back to LocalAppData Programs install location on Windows', async () => {
    const root = await createTempDir()
    const localAppData = path.join(root, 'LocalAppData')
    const programsDir = path.join(localAppData, 'Programs', 'magpie')
    await mkdir(programsDir, { recursive: true })
    const comFile = path.join(programsDir, 'magpie.com')
    await writeFile(comFile, '')

    const resolved = await findMagpieBinary({
      platform: 'win32',
      cwd: root,
      homeDir: root,
      env: {
        PATH: path.join(root, 'missing-bin'),
        PATHEXT: '.COM;.EXE',
        LOCALAPPDATA: localAppData
      }
    })
    expect(resolved?.toLowerCase()).toBe(comFile.toLowerCase())
  })
})
