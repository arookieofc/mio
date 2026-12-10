import { randomUUID } from 'node:crypto'
import { access, readFile } from 'node:fs/promises'
import { connect, type Socket } from 'node:net'
import { encodeNdjson } from '../../../shared/json-stream/main-process-ndjson-framer'
import { ptySpawnHealthPlatformCoverage } from './daemon-health-identity'
import { daemonSocketDirIsTrusted } from '../endpoint/publication/daemon-socket-endpoint-path'
import { PROTOCOL_VERSION } from '../protocol/daemon-protocol-version'
import type { HelloMessage, HelloResponse } from '../protocol/daemon-hello-protocol'
import type {
  SystemResolverHealth,
  SystemResolverHealthResult
} from '../protocol/daemon-rpc-contract'

const HEALTH_CHECK_TIMEOUT_MS = 3_000
// SIGSTOP also blocks listSessions; inject failure so e2e can test preserving live sessions reliably.
export const E2E_FORCE_DAEMON_HEALTH_UNREACHABLE_ENV = 'MIO_E2E_FORCE_DAEMON_HEALTH_UNREACHABLE'

// Rejected means handshake refusal or malformed reply; unreachable includes live but slow daemons.
export type DaemonHealth = 'healthy' | 'unreachable' | 'rejected' | 'pty-spawn-unhealthy'

export type DaemonHealthCheck = {
  verdict: DaemonHealth
  coverage: 'pty-spawn' | 'handshake'
}

function readPtySpawnHealthCoverage(
  payload: unknown,
  fallback: DaemonHealthCheck['coverage']
): DaemonHealthCheck['coverage'] {
  if (typeof payload !== 'object' || payload === null) {
    return fallback
  }
  const coverage = 'coverage' in payload ? payload.coverage : undefined
  return coverage === 'pty-spawn' || coverage === 'handshake' ? coverage : fallback
}

type DaemonHealthProbe<TResult> = {
  unreachable: TResult
  rejected: TResult
  protocolVersion: number
  clientId: () => string
  request: { id: string; type: 'ptySpawnHealth' | 'systemResolverHealth' }
  finishOnClose?: boolean
  readResponse(message: Record<string, unknown>): TResult
}

function startDaemonHealthExchange<TResult>(
  token: string,
  probe: DaemonHealthProbe<TResult>,
  resolve: (result: TResult) => void
) {
  let settled = false
  let sock: Socket | null = null
  let buffer = ''
  const settle = (result: TResult): void => {
    if (settled) {
      return
    }
    settled = true
    clearTimeout(timer)
    removeSocketListeners()
    sock?.destroy()
    resolve(result)
  }
  const removeSocketListeners = (): void => {
    sock?.off('error', onError)
    if (probe.finishOnClose) {
      sock?.off('close', onError)
    }
    sock?.off('connect', onConnect)
    sock?.off('data', onData)
  }
  const onError = (): void => settle(probe.unreachable)
  const onConnect = (): void => {
    const hello: HelloMessage = {
      type: 'hello',
      version: probe.protocolVersion,
      token,
      clientId: probe.clientId(),
      role: 'control'
    }
    sock?.write(encodeNdjson(hello))
  }
  const onData = (chunk: Buffer): void => {
    if (settled) {
      return
    }
    buffer += chunk.toString()
    for (;;) {
      const newlineIdx = buffer.indexOf('\n')
      if (newlineIdx === -1) {
        break
      }
      const line = buffer.slice(0, newlineIdx)
      buffer = buffer.slice(newlineIdx + 1)
      if (!line) {
        continue
      }

      let message: Record<string, unknown>
      try {
        message = JSON.parse(line) as Record<string, unknown>
      } catch {
        settle(probe.rejected)
        return
      }

      if (message.type === 'hello') {
        if (!(message as HelloResponse).ok) {
          settle(probe.rejected)
          return
        }
        sock?.write(encodeNdjson(probe.request))
        continue
      }

      if (message.id === probe.request.id) {
        settle(probe.readResponse(message))
        return
      }
    }
  }
  const timer = setTimeout(onError, HEALTH_CHECK_TIMEOUT_MS)

  return {
    markUnreachable: onError,
    attach(socket: Socket): void {
      sock = socket
      sock.on('error', onError)
      if (probe.finishOnClose) {
        sock.on('close', onError)
      }
      sock.on('connect', onConnect)
      sock.on('data', onData)
    }
  }
}

export async function checkDaemonHealthWithCoverage(
  socketPath: string,
  tokenPath: string
): Promise<DaemonHealthCheck> {
  // Missing coverage from older Windows daemons proves only the handshake, never PTY spawning.
  const fallbackCoverage = ptySpawnHealthPlatformCoverage()
  if (process.env[E2E_FORCE_DAEMON_HEALTH_UNREACHABLE_ENV] === '1') {
    return { verdict: 'unreachable', coverage: fallbackCoverage }
  }

  if (process.platform !== 'win32') {
    const socketExists = await access(socketPath).then(
      () => true,
      () => false
    )
    if (!socketExists) {
      return { verdict: 'unreachable', coverage: fallbackCoverage }
    }
  }

  let token: string
  try {
    token = (await readFile(tokenPath, 'utf8')).trim()
  } catch {
    return { verdict: 'unreachable', coverage: fallbackCoverage }
  }

  return new Promise((resolve) => {
    const unreachable: DaemonHealthCheck = { verdict: 'unreachable', coverage: fallbackCoverage }
    const exchange = startDaemonHealthExchange<DaemonHealthCheck>(
      token,
      {
        unreachable,
        rejected: { verdict: 'rejected', coverage: fallbackCoverage },
        protocolVersion: PROTOCOL_VERSION,
        clientId: () => 'health-check',
        // Ping cannot detect stale cwd or PTY-helper failures.
        request: { id: 'health-1', type: 'ptySpawnHealth' },
        readResponse: (message) => ({
          verdict: message.ok === true ? 'healthy' : 'pty-spawn-unhealthy',
          coverage: readPtySpawnHealthCoverage(message.payload, fallbackCoverage)
        })
      },
      resolve
    )
    if (!daemonSocketDirIsTrusted(socketPath)) {
      exchange.markUnreachable()
      return
    }
    exchange.attach(connect({ path: socketPath }))
  })
}

export async function checkDaemonHealth(
  socketPath: string,
  tokenPath: string
): Promise<DaemonHealth> {
  return (await checkDaemonHealthWithCoverage(socketPath, tokenPath)).verdict
}

function isSystemResolverHealth(value: unknown): value is SystemResolverHealth {
  return value === 'healthy' || value === 'unhealthy' || value === 'unknown'
}

export async function getMacDaemonSystemResolverHealth(
  socketPath: string,
  tokenPath: string,
  protocolVersion = PROTOCOL_VERSION
): Promise<SystemResolverHealth> {
  if (process.platform !== 'darwin') {
    return 'unknown'
  }

  const socketExists = await access(socketPath).then(
    () => true,
    () => false
  )
  if (!socketExists) {
    return 'unknown'
  }

  let token: string
  try {
    token = (await readFile(tokenPath, 'utf8')).trim()
  } catch {
    return 'unknown'
  }

  return new Promise((resolve) => {
    const exchange = startDaemonHealthExchange<SystemResolverHealth>(
      token,
      {
        unreachable: 'unknown',
        rejected: 'unknown',
        protocolVersion,
        // The daemon evicts an older control socket that reuses a clientId.
        clientId: () => `resolver-health-check-${randomUUID()}`,
        // Probe inside the daemon: external launchctl bsexec can misclassify its resolver health.
        request: { id: 'resolver-health-1', type: 'systemResolverHealth' },
        finishOnClose: true,
        readResponse: (message) => {
          if (!message.ok || typeof message.payload !== 'object' || message.payload === null) {
            return 'unknown'
          }
          const payload = message.payload as Partial<SystemResolverHealthResult>
          return isSystemResolverHealth(payload.health) ? payload.health : 'unknown'
        }
      },
      resolve
    )
    if (!daemonSocketDirIsTrusted(socketPath)) {
      exchange.markUnreachable()
      return
    }
    exchange.attach(connect({ path: socketPath }))
  })
}
