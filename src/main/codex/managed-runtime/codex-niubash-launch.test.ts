import { mkdtemp, mkdir, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join, delimiter } from 'node:path'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  getAppEnvironment,
  hasAppEnvironment,
  setAppEnvironment
} from '../../../shared/app-lifecycle/app-environment'
import {
  CODEX_NIUBASH_BUNDLE,
  CODEX_NIUBASH_ENV
} from '../../../shared/agent-launch/startup/codex-niubash-bundle'
import { withBundledNiubashCodex } from './codex-niubash-launch'

describe.runIf(process.platform === 'win32' && process.arch === 'x64')(
  'the bundled Codex runtime',
  () => {
    let root: string
    let codex: string
    let niubash: string
    const stock = { command: 'codex', prefixArgs: [] }
    const original = hasAppEnvironment() ? getAppEnvironment() : null

    beforeEach(async () => {
      root = await mkdtemp(join(tmpdir(), 'mio-codex-launch-'))
      const bin = join(root, CODEX_NIUBASH_BUNDLE, 'bin')
      const tools = join(root, 'Winuxsh')
      await mkdir(bin, { recursive: true })
      await mkdir(tools)
      codex = join(bin, 'codex.exe')
      niubash = join(tools, 'niu.exe')
      await Promise.all([
        writeFile(codex, ''),
        writeFile(niubash, ''),
        writeFile(join(root, CODEX_NIUBASH_BUNDLE, 'mio-build.json'), '{"version":"0.174.0"}')
      ])
      setAppEnvironment({
        getPath: () => root,
        getAppPath: () => root,
        getVersion: () => '1.0.0',
        isPackaged: () => true,
        onWillQuit: vi.fn(),
        exit: vi.fn(),
        getAppMetrics: () => []
      })
    })

    afterEach(async () => {
      if (original) {
        setAppEnvironment(original)
      } else {
        Reflect.deleteProperty(globalThis, Symbol.for('mio.host.appEnvironment'))
      }
      await rm(root, { recursive: true, force: true })
    })

    it('uses a trusted bundle and replaces the inherited Windows variable alias', async () => {
      const result = await withBundledNiubashCodex(stock, {
        Path: ['.', join(root, 'Winuxsh')].join(delimiter),
        mio_codex_niubash: 'C:\\foreign\\niu.exe'
      })
      expect(result.command).toBe(codex)
      expect(result.niubashEnv).toEqual({ [CODEX_NIUBASH_ENV]: niubash })
      expect(result.environment?.[CODEX_NIUBASH_ENV]).toBe(niubash)
      expect(result.environment).not.toHaveProperty('mio_codex_niubash')
    })

    it('does not downgrade a newer installed Codex runtime', async () => {
      const official = join(root, 'codex.cmd')
      const env = { ...process.env, PATH: join(root, 'Winuxsh') }
      await writeFile(official, '@echo codex-cli 0.175.0\r\n')
      const invocation = { command: official, prefixArgs: [] }
      expect((await withBundledNiubashCodex(invocation, env)).command).toBe(official)
      await writeFile(official, '@echo codex-cli 0.174.0\r\n')
      expect((await withBundledNiubashCodex(invocation, env)).command).toBe(codex)
    })

    it('preserves explicit runtimes and falls back if the shell or bundle is unavailable', async () => {
      const path = { PATH: join(root, 'Winuxsh') }
      const custom = {
        command: 'D:\\Custom\\codex.exe',
        configuredProgram: 'codex.exe',
        prefixArgs: []
      }
      expect((await withBundledNiubashCodex(custom, path)).command).toBe(custom.command)
      expect((await withBundledNiubashCodex(stock, { PATH: '.' })).command).toBe(stock.command)
      await rm(codex)
      expect((await withBundledNiubashCodex(stock, path)).command).toBe(stock.command)
    })
  }
)
