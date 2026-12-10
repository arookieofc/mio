import { EventEmitter } from 'node:events'
import { PassThrough } from 'node:stream'
import type { ProcessSpec } from '@mio/process-host/process-spec'
import { afterEach, describe, expect, it, vi } from 'vitest'
import {
  ensureManagedMagpieGateway,
  getManagedMagpieGatewayState,
  stopManagedMagpieGateway,
  type ManagedGatewayChild
} from './magpie-gateway-supervisor'

class MockChildProcess extends EventEmitter implements ManagedGatewayChild {
  readonly stdout = new PassThrough()
  readonly stderr = new PassThrough()
  readonly pid = 31337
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

function offlineProbe(): Promise<{
  reachable: boolean
  version: string | null
  error: string | null
}> {
  return Promise.resolve({ reachable: false, version: null, error: 'offline' })
}

function onlineProbe(): Promise<{
  reachable: boolean
  version: string | null
  error: string | null
}> {
  return Promise.resolve({ reachable: true, version: '0.1.6098', error: null })
}

const target = {
  port: 3425,
  baseUrl: 'http://127.0.0.1:3425',
  file: null
}

afterEach(async () => {
  await stopManagedMagpieGateway()
})

describe('magpie-gateway-supervisor', () => {
  it('adopts an already running external gateway instead of spawning', async () => {
    const spawnImpl = vi.fn()
    const state = await ensureManagedMagpieGateway({
      binaryPath: '/usr/local/bin/magpie',
      resolveTargetImpl: () =>
        Promise.resolve({
          ...target,
          file: {
            addr: '127.0.0.1:3425',
            host: '127.0.0.1',
            port: 3425,
            pid: 44088,
            serves: 'app',
            version: '0.1.6098',
            started: null
          }
        }),
      probeImpl: onlineProbe,
      spawnImpl
    })
    expect(spawnImpl).not.toHaveBeenCalled()
    expect(state).toEqual({
      running: true,
      managedByMio: false,
      baseUrl: 'http://127.0.0.1:3425',
      port: 3425,
      pid: 44088,
      role: 'app',
      error: null
    })
  })

  it('spawns magpie serve and reports running once the gateway answers', async () => {
    const mockChild = new MockChildProcess()
    const spawnImpl = vi.fn((_spec: ProcessSpec): ManagedGatewayChild => mockChild)
    let probes = 0
    const probeImpl = vi.fn(() => {
      probes += 1
      return probes >= 2 ? onlineProbe() : offlineProbe()
    })

    const pending = ensureManagedMagpieGateway({
      binaryPath: '/usr/local/bin/magpie',
      resolveTargetImpl: () => Promise.resolve(target),
      probeImpl,
      pollIntervalMs: 5,
      spawnImpl,
      terminateImpl: async () => {
        mockChild.markTerminated()
      }
    })
    const state = await pending
    expect(spawnImpl).toHaveBeenCalledTimes(1)
    const spec = spawnImpl.mock.calls[0]?.[0]
    expect(spec?.program).toBe('/usr/local/bin/magpie')
    expect(spec?.args).toEqual(['serve'])
    expect(state).toEqual({
      running: true,
      managedByMio: true,
      baseUrl: 'http://127.0.0.1:3425',
      port: 3425,
      pid: 31337,
      role: 'serve',
      error: null
    })

    const stopped = await stopManagedMagpieGateway()
    expect(stopped.running).toBe(false)
    expect(mockChild.terminateCount).toBe(1)
  })

  it('times out and terminates the child when the gateway never answers', async () => {
    const mockChild = new MockChildProcess()
    const spawnImpl = vi.fn((_spec: ProcessSpec): ManagedGatewayChild => mockChild)
    const terminateImpl = vi.fn(async () => {
      mockChild.markTerminated()
    })

    await expect(
      ensureManagedMagpieGateway({
        binaryPath: '/usr/local/bin/magpie',
        timeoutMs: 60,
        pollIntervalMs: 5,
        resolveTargetImpl: () => Promise.resolve(target),
        probeImpl: offlineProbe,
        spawnImpl,
        terminateImpl
      })
    ).rejects.toThrow('Timed out waiting for Magpie gateway')
    expect(terminateImpl).toHaveBeenCalledTimes(1)
    expect(getManagedMagpieGatewayState().error).toContain('Timed out')
  })

  it('rejects when the child exits before becoming ready', async () => {
    const mockChild = new MockChildProcess()
    const spawnImpl = vi.fn((_spec: ProcessSpec): ManagedGatewayChild => {
      queueMicrotask(() => {
        mockChild.exitCode = 2
        mockChild.emit('exit', 2, null)
      })
      return mockChild
    })

    const pending = ensureManagedMagpieGateway({
      binaryPath: '/usr/local/bin/magpie',
      pollIntervalMs: 5,
      resolveTargetImpl: () => Promise.resolve(target),
      probeImpl: offlineProbe,
      spawnImpl,
      terminateImpl: async () => {
        mockChild.markTerminated()
      }
    })
    await expect(pending).rejects.toThrow('exited before becoming ready')
    expect(getManagedMagpieGatewayState().running).toBe(false)
  })
})
