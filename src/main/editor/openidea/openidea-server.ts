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

  async function request<T>(method: string, params: Record<string, unknown>): Promise<T> {
    if (closed) {
      throw new Error('OpenIDEA server disconnected')
    }
    const timer = setTimeout(close, 30_000)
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
      return rpc.onNotification('event', listener)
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
    invoke<T>(cmd: string, args: Record<string, unknown>): Promise<T> {
      return request<T>('invoke', { window: 'main', cmd, args })
    }
  }
}
