import { EventEmitter } from 'node:events'
import { PassThrough } from 'node:stream'
import type { ProcessSpec } from '@mio/process-host/process-spec'
import { describe, expect, it, vi } from 'vitest'
import type {
  MagpieAccountLoginEvent,
  MagpieLogStreamEvent
} from '../../shared/magpie/magpie-types'
import { startMagpieAccountLoginStream } from './magpie-account-login-stream'
import type { MagpieManagedChild } from './magpie-child-process'
import { startMagpieLogStream } from './magpie-log-stream'

class MockStreamChild extends EventEmitter implements MagpieManagedChild {
  readonly stdout = new PassThrough()
  readonly stderr = new PassThrough()
  readonly pid = 9001
  exitCode: number | null = null
  signalCode: NodeJS.Signals | null = null
  killed = false
  terminateCount = 0

  markClosed(code: number | null = 0, signal: NodeJS.Signals | null = null): void {
    this.exitCode = code
    this.signalCode = signal
    this.killed = signal !== null
    queueMicrotask(() => {
      this.emit('exit', code, signal)
      this.emit('close', code, signal)
    })
  }
}

describe('startMagpieLogStream', () => {
  it('buffers chunked lines, strips ANSI, redacts secrets, and terminates on abort', async () => {
    const child = new MockStreamChild()
    const spawnImpl = vi.fn((_spec: ProcessSpec): MagpieManagedChild => child)
    const terminateImpl = vi.fn(async () => {
      child.terminateCount += 1
      child.markClosed(null, 'SIGTERM')
    })

    const controller = new AbortController()
    const events: MagpieLogStreamEvent[] = []
    await startMagpieLogStream(
      { lines: 25, signal: controller.signal, emit: (event) => events.push(event) },
      { binaryPath: '/bin/magpie', spawnImpl, terminateImpl }
    )

    expect(spawnImpl.mock.calls[0]?.[0].args).toEqual(['log', '-f', '-n', '25'])
    child.stdout.write('\u001b[32mline 1 sk-secret-12345')
    child.stdout.write(' done\u001b[0m\nline 2 Bearer tok_abc987\n')

    await vi.waitFor(() => {
      expect(events).toEqual([
        { type: 'ready' },
        { type: 'lines', lines: ['line 1 sk-\u2026 done', 'line 2 Bearer \u2026'] }
      ])
    })

    controller.abort()
    expect(terminateImpl).toHaveBeenCalledTimes(1)
  })
})

describe('startMagpieAccountLoginStream', () => {
  it('extracts auth URL and device code, refreshes accounts on exit 0, and cleans up on abort', async () => {
    const child = new MockStreamChild()
    const spawnImpl = vi.fn((_spec: ProcessSpec): MagpieManagedChild => child)
    const terminateImpl = vi.fn(async () => {
      child.terminateCount += 1
      child.markClosed(null, 'SIGTERM')
    })
    const events: MagpieAccountLoginEvent[] = []

    const listAccountsImpl = vi.fn(async () => [
      {
        agent: 'copilot',
        user: 'octocat',
        plan: 'pro',
        active: true,
        on: true,
        windows: [],
        readAt: null
      }
    ])

    await startMagpieAccountLoginStream(
      {
        agent: 'copilot',
        host: 'acme.ghe.com',
        emit: (event) => events.push(event)
      },
      { binaryPath: '/bin/magpie', spawnImpl, terminateImpl, listAccountsImpl }
    )

    expect(spawnImpl.mock.calls[0]?.[0].args).toEqual([
      'accounts',
      'add',
      'copilot',
      '--host',
      'acme.ghe.com'
    ])

    child.stdout.write('Open https://acme.ghe.com/login/device and enter code ABCD-1234\n')
    child.markClosed(0, null)

    await vi.waitFor(() => {
      expect(events).toEqual([
        { type: 'started', agent: 'copilot' },
        {
          type: 'output',
          line: 'Open https://acme.ghe.com/login/device and enter code ABCD-1234',
          authUrl: 'https://acme.ghe.com/login/device',
          deviceCode: 'ABCD-1234'
        },
        {
          type: 'done',
          ok: true,
          message: 'Account signed in.',
          accounts: [
            {
              agent: 'copilot',
              user: 'octocat',
              plan: 'pro',
              active: true,
              on: true,
              windows: [],
              readAt: null
            }
          ]
        }
      ])
    })
  })

  it('rejects host option on non-copilot agents and terminates on abort', async () => {
    await expect(
      startMagpieAccountLoginStream({
        agent: 'claude',
        host: 'acme.ghe.com',
        emit: () => {}
      })
    ).rejects.toThrow('only supported for Copilot')

    const child = new MockStreamChild()
    const terminateImpl = vi.fn(async () => {
      child.markClosed(null, 'SIGTERM')
    })
    const controller = new AbortController()
    await startMagpieAccountLoginStream(
      { agent: 'claude', signal: controller.signal, emit: () => {} },
      {
        binaryPath: '/bin/magpie',
        spawnImpl: () => child,
        terminateImpl
      }
    )
    controller.abort()
    expect(terminateImpl).toHaveBeenCalledTimes(1)
  })
})
