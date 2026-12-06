import type * as NodeFs from 'node:fs'
import { mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, expect, it, vi } from 'vitest'

const actualNodeFs = await vi.importActual<typeof NodeFs>('node:fs')

afterEach(() => {
  vi.restoreAllMocks()
  vi.doUnmock('node:fs')
  vi.resetModules()
})

it('never replaces an incumbent when its liveness probe is inconclusive', async () => {
  const directory = mkdtempSync(join(tmpdir(), 'orca-endpoint-ownership-'))
  const boundPath = join(directory, 'bound')
  const canonicalPath = join(directory, 'canonical')
  writeFileSync(boundPath, 'newcomer')
  writeFileSync(canonicalPath, 'incumbent')
  const renameSync = vi.fn()
  vi.doMock('node:fs', () => {
    return {
      ...actualNodeFs,
      linkSync: () => {
        throw Object.assign(new Error('injected EEXIST'), { code: 'EEXIST' })
      },
      renameSync
    }
  })
  vi.spyOn(process, 'platform', 'get').mockReturnValue('linux')
  vi.resetModules()

  try {
    const { publishDaemonEndpoint } = await import('../daemon-endpoint-ownership')
    const outcome = await publishDaemonEndpoint(boundPath, canonicalPath, async () => 'unknown')

    expect(outcome).toEqual({ status: 'inconclusive' })
    expect(renameSync).not.toHaveBeenCalled()
    expect(readFileSync(canonicalPath, 'utf8')).toBe('incumbent')
  } finally {
    rmSync(directory, { recursive: true, force: true })
  }
})
