import { EventEmitter } from 'node:events'
import { constants } from 'node:fs'
import { access, stat } from 'node:fs/promises'
import { isAbsolute, join } from 'node:path'
import { hasAppEnvironment, getAppEnvironment } from '../../../shared/app-lifecycle/app-environment'
import {
  OPENIDEA_PROTOCOL,
  openIdeaServerArtifact
} from '../../../shared/editor/openidea-distribution'
import { spawnProcess } from '@orca/process-host'
import {
  createMessageConnection,
  StreamMessageReader,
  StreamMessageWriter
} from 'vscode-jsonrpc/node'

let lastExecutable: { path: string; check: Promise<string | undefined> } | undefined

async function executable(path: string): Promise<string | undefined> {
  try {
    if (!(await stat(path)).isFile()) {
      return undefined
    }
    await access(path, constants.X_OK)
    return path
  } catch {
    return undefined
  }
}

export async function configuredOpenIdeaServer(): Promise<string | undefined> {
  // Only the host's explicit override or its installed runtime can supply executable code.
  const override = process.env.ORCA_OPENIDEA_SERVER
  let path = override
  if (!path && hasAppEnvironment() && getAppEnvironment().isPackaged()) {
    path = join(
      getAppEnvironment().getAppPath(),
      openIdeaServerArtifact(process.platform === 'win32')
    )
  }
  if (!path || !isAbsolute(path)) {
    return undefined
  }
  if (lastExecutable?.path !== path) {
    lastExecutable = { path, check: executable(path) }
  }
  return lastExecutable.check
}

export function startOpenIdeaServer(binary: string) {
  const child = spawnProcess({ program: binary, args: ['--stdio'], stdio: 'pipe' })
  const rpc = createMessageConnection(
    new StreamMessageReader(child.stdout),
    new StreamMessageWriter(child.stdin)
  )
  const events = new EventEmitter()
  rpc.onNotification('event', (message) => {
    events.emit('ide-event', message)
  })
  rpc.onNotification('channel', ({ id, data }) => {
    events.emit(`channel:${id}`, data)
  })
  let nextOutputChannel = 0x40000000
  child.stderr.resume()
  let closed = false
  const close = (): void => {
    if (closed) {
      return
    }
    closed = true
    rpc.dispose()
    child.stdin.end()
    // EOF lets the host shut down language servers before exiting.
    if (child.exitCode === null && child.signalCode === null) {
      const timer = setTimeout(() => child.kill(), 15_000)
      timer.unref()
      child.once('close', () => clearTimeout(timer))
    }
  }
  child.once('error', close)
  child.once('close', close)
  child.stdin.on('error', close)
  rpc.onClose(close)
  rpc.listen()

  async function request<T>(
    method: string,
    params: Record<string, unknown>,
    timeoutMs: number | null = 30_000
  ): Promise<T> {
    if (closed) {
      throw new Error('OpenIDEA server disconnected')
    }
    const timer = timeoutMs === null ? undefined : setTimeout(close, timeoutMs)
    try {
      return await rpc.sendRequest<T>(method, params)
    } finally {
      clearTimeout(timer)
    }
  }

  return {
    close,
    onClose: rpc.onDispose,
    onEvent<T>(listener: (message: { window: string | null; event: T }) => void) {
      events.on('ide-event', listener)
      return { dispose: () => events.off('ide-event', listener) }
    },
    outputChannel<T>(listener: (data: T) => void) {
      const id = nextOutputChannel++
      const key = `channel:${id}`
      events.on(key, listener)
      return { id, dispose: () => events.off(key, listener) }
    },
    get closed() {
      return closed
    },
    async initialize(): Promise<void> {
      const info = await request<{ protocol: number }>('initialize', { version: OPENIDEA_PROTOCOL })
      if (info.protocol !== OPENIDEA_PROTOCOL) {
        throw new Error(`Unsupported OpenIDEA protocol ${info.protocol}`)
      }
    },
    invoke<T>(cmd: string, args: Record<string, unknown>, timeoutMs?: number | null): Promise<T> {
      return request<T>('invoke', { window: 'main', cmd, args }, timeoutMs)
    }
  }
}
