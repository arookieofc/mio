import { randomUUID } from 'node:crypto'
import { EventEmitter } from 'node:events'
import { win32 } from 'node:path'
import { StringDecoder } from 'node:string_decoder'
import type { ClientChannel } from 'ssh2'
import { toAppSshPtyId } from '../../../shared/remote-runtime/ssh/ssh-pty-id'
import { toSshExecutionHostId } from '../../../shared/execution-host/execution-host'
import { quotePosixShell } from '../../../shared/shell/launch/shell-argument-quoting'
import type { IPtyProvider } from '../../providers/pty/provider-contract'
import { directConnection, directShellCommand, remotePaths } from './direct-ssh-workspace'

const events = new EventEmitter()
const providers = new Map<string, IPtyProvider>()

export const directPtyEvents: Pick<IPtyProvider, 'onData' | 'onExit'> = {
  onData(callback) {
    events.on('data', callback)
    return () => events.off('data', callback)
  },
  onExit(callback) {
    events.on('exit', callback)
    return () => events.off('exit', callback)
  }
}

export function directPtyProviders() {
  return Array.from(providers, ([targetId, provider]) => ({
    hostId: toSshExecutionHostId(targetId),
    provider
  }))
}

export function directPtyProvider(targetId: string): IPtyProvider {
  const existing = providers.get(targetId)
  if (existing) {
    return existing
  }
  const channels = new Map<
    string,
    { channel: ClientChannel; cwd: string; worktreeId?: string; paneKey?: string }
  >()
  const get = (id: string) => {
    const row = channels.get(id)
    if (!row) {
      throw new Error('SSH terminal is no longer connected')
    }
    return row
  }
  const send = (id: string, data: string) => {
    const channel = channels.get(id)?.channel
    if (!channel?.writable) {
      return false
    }
    channel.write(data)
    return true
  }
  const provider: IPtyProvider = {
    ...directPtyEvents,
    async spawn(options) {
      if (options.attachOnly || (options.sessionId && !options.isNewSession)) {
        if (options.sessionId && channels.has(options.sessionId)) {
          return { id: options.sessionId }
        }
        throw new Error('SSH_SESSION_EXPIRED: direct SSH terminal is gone')
      }
      if (options.launchAgent) {
        throw new Error(
          'Use native chat to run an agent with your local account on an SSH project.'
        )
      }
      const cwd = options.cwd
      if (!cwd || !remotePaths(cwd).isAbsolute(cwd) || /[\0\r\n]/.test(cwd)) {
        throw new Error('Invalid SSH working directory')
      }
      const connection = directConnection(targetId)
      const channel = await connection.shell({
        term: 'xterm-256color',
        cols: options.cols,
        rows: options.rows
      })
      const id = toAppSshPtyId(targetId, randomUUID())
      const decoder = new StringDecoder('utf8')
      const publish = (data: string) => {
        if (data) {
          events.emit('data', { id, data })
        }
      }
      if (providers.get(targetId) !== provider) {
        channel.close()
        throw new Error('SSH session changed')
      }
      channels.set(id, { channel, cwd, worktreeId: options.worktreeId, paneKey: options.paneKey })
      channel.on('data', (bytes: Buffer) => publish(decoder.write(bytes)))
      channel.on('error', () => channel.close())
      channel.once('close', (code?: number) => {
        publish(decoder.end())
        channels.delete(id)
        if (!channels.size) {
          providers.delete(targetId)
        }
        events.emit('exit', { id, code: code ?? 1 })
      })
      const startup = options.commandDelivery === 'provider' ? options.command : undefined
      const start =
        remotePaths(cwd) === win32
          ? directShellCommand(cwd, startup ?? '', true).replace('-NonInteractive', '-NoExit')
          : `cd ${quotePosixShell(cwd)} || exit 1${startup ? `\n${startup}` : ''}`
      channel.write(`${start}\r`)
      return { id }
    },
    async attach(id) {
      get(id)
      return { id }
    },
    write: send,
    writeWithSettlement: (id, data) =>
      send(id, data)
        ? { outcome: 'accepted' }
        : { outcome: 'refused', reason: 'provider_unavailable' },
    resize(id, cols, rows) {
      get(id).channel.setWindow(rows, cols, 0, 0)
    },
    async shutdown(id) {
      channels.get(id)?.channel.close()
    },
    async sendSignal(id, signal) {
      get(id).channel.signal(signal)
    },
    getCwd: async (id) => get(id).cwd,
    getInitialCwd: async (id) => get(id).cwd,
    async clearBuffer(id) {
      get(id)
      events.emit('data', { id, data: '\x1b[3J\x1b[2J\x1b[H' })
    },
    async resetInputModes() {},
    acknowledgeDataEvent() {},
    hasChildProcesses: async (id) => channels.has(id),
    getForegroundProcess: async () => null,
    serialize: async () => '[]',
    async revive() {},
    listProcesses: async () =>
      Array.from(channels, ([id, { cwd, worktreeId, paneKey }]) => ({
        id,
        cwd,
        worktreeId,
        paneKey,
        title: 'SSH'
      })),
    getDefaultShell: async () => '',
    getProfiles: async () => [],
    onReplay: () => () => {}
  }
  providers.set(targetId, provider)
  return provider
}
