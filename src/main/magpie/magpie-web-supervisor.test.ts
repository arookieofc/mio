import { EventEmitter } from 'node:events'
import { PassThrough } from 'node:stream'
import type { ProcessSpec } from '@mio/process-host/process-spec'
import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  ensureManagedMagpieWeb,
  getManagedMagpieWebState,
  parseMagpieWebLink,
  stopManagedMagpieWeb,
  type ManagedWebChild
} from './magpie-web-supervisor'

class MockChildProcess extends EventEmitter implements ManagedWebChild {
  readonly stdout = new PassThrough()
  readonly stderr = new PassThrough()
  readonly pid = 42424
  exitCode: number | null = null
  signalCode: NodeJS.Signals | null = null
  killed = false
  terminateCount = 0

  markTerminated(): void {
    this.terminateCount += 1
    this.killed = true
    this.exitCode = 0
    this.signalCode = 'SIGTERM'
    queueMicrotask(() => {
      this.emit('exit', this.exitCode, this.signalCode)
      this.emit('close', this.exitCode, this.signalCode)
    })
  }
}

afterEach(async () => {
  await stopManagedMagpieWeb()
})

describe('magpie-web-supervisor', () => {
  it('parses ANSI-decorated localhost Magpie Web links', () => {
    const decorated =
      '\u001b[32m●\u001b[0m magpie web on \u001b[4mhttp://127.0.0.1:51234/?k=abcdef0123456789\u001b[0m\n'
    expect(parseMagpieWebLink(decorated)).toEqual({
      url: 'http://127.0.0.1:51234/?k=abcdef0123456789',
      port: 51234
    })
    expect(parseMagpieWebLink('http://example.com/?k=abc')).toBeNull()
    expect(parseMagpieWebLink('http://127.0.0.1:99999/?k=abc')).toBeNull()
  })

  it('deduplicates concurrent starts and cleans up cleanly on stop', async () => {
    const mockChild = new MockChildProcess()
    const spawnImpl = vi.fn((_spec: ProcessSpec): ManagedWebChild => mockChild)
    const terminateImpl = vi.fn(async () => {
      mockChild.markTerminated()
    })

    const p1 = ensureManagedMagpieWeb({
      binaryPath: '/usr/local/bin/magpie',
      spawnImpl,
      terminateImpl
    })
    const p2 = ensureManagedMagpieWeb({
      binaryPath: '/usr/local/bin/magpie',
      spawnImpl,
      terminateImpl
    })

    const capturedSpec = spawnImpl.mock.calls[0]?.[0]
    const key = capturedSpec?.env?.MAGPIE_WEB_KEY
    expect(key).toMatch(/^[0-9a-f]{32}$/)
    expect(capturedSpec?.program).toBe('/usr/local/bin/magpie')
    expect(capturedSpec?.args).toEqual(['web', '--addr', '127.0.0.1:0', '--no-open', '--gateway'])
    expect(capturedSpec?.detached).toBe(process.platform !== 'win32')

    mockChild.stdout.write(`● magpie web on http://127.0.0.1:54321/?k=${key}\n`)

    const [s1, s2] = await Promise.all([p1, p2])
    expect(spawnImpl).toHaveBeenCalledTimes(1)
    expect(s1).toEqual({
      running: true,
      managedByMio: true,
      url: `http://127.0.0.1:54321/?k=${key}`,
      port: 54321,
      pid: 42424,
      error: null
    })
    expect(s2).toEqual(s1)

    const stopped = await stopManagedMagpieWeb()
    expect(terminateImpl).toHaveBeenCalledTimes(1)
    expect(mockChild.terminateCount).toBe(1)
    expect(stopped).toEqual({
      running: false,
      managedByMio: false,
      url: null,
      port: null,
      pid: null,
      error: null
    })
    expect(getManagedMagpieWebState().running).toBe(false)
  })

  it('fails with timeout error and terminates child if link is never printed', async () => {
    const mockChild = new MockChildProcess()
    const spawnImpl = vi.fn((): ManagedWebChild => mockChild)
    const terminateImpl = vi.fn(async () => {
      mockChild.markTerminated()
    })

    await expect(
      ensureManagedMagpieWeb({
        binaryPath: '/usr/local/bin/magpie',
        timeoutMs: 40,
        spawnImpl,
        terminateImpl
      })
    ).rejects.toThrow('Timed out waiting for Magpie Web UI')
    expect(terminateImpl).toHaveBeenCalledTimes(1)
    expect(mockChild.terminateCount).toBe(1)
  })
})
