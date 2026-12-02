import { EventEmitter } from 'node:events'
import { isAbsolute } from 'node:path'
import { spawnProcess } from '@orca/process-host'
import {
  createMessageConnection,
  StreamMessageReader,
  StreamMessageWriter
} from 'vscode-jsonrpc/node'

/** The executable is selected by the execution host, never by a workspace or an RPC caller. */
export function configuredOpenIdeaServer(): string | undefined {
  const binary = process.env.ORCA_OPENIDEA_SERVER
  return binary && isAbsolute(binary) ? binary : undefined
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
      const info = await request<{ protocol: number }>('initialize', { version: 4 })
      if (info.protocol !== 4) {
        throw new Error(`Unsupported OpenIDEA protocol ${info.protocol}`)
      }
    },
    invoke<T>(cmd: string, args: Record<string, unknown>, timeoutMs?: number | null): Promise<T> {
      return request<T>('invoke', { window: 'main', cmd, args }, timeoutMs)
    }
  }
}
