import type {
  MagpieAccountLoginEvent,
  MagpieSubscriptionAccount
} from '../../shared/magpie/magpie-types'
import { stripAnsiEscapeSequences } from '../../shared/terminal/protocol/escape/ansi-escape-sequences'
import { listMagpieAccounts } from './magpie-accounts'
import { launchMagpieChild, type MagpieSpawnOptions } from './magpie-child-process'
import { findMagpieBinary } from './magpie-discovery'
import { redactMagpieSecrets } from './magpie-secret-redaction'

const LOGIN_TIMEOUT_MS = 5 * 60 * 1000
const LOGIN_AGENT_PATTERN = /^[a-z0-9][a-z0-9._-]{0,63}$/
const COPILOT_HOST_PATTERN = /^[a-zA-Z0-9][a-zA-Z0-9.-]{0,127}$/
const AUTH_URL_PATTERN = /https:\/\/[^\s"'<>]+/i
const DEVICE_CODE_PATTERN = /\b[A-Z0-9]{4}-[A-Z0-9]{4}\b/

export type MagpieAccountLoginStreamOptions = MagpieSpawnOptions & {
  timeoutMs?: number
  listAccountsImpl?: () => Promise<MagpieSubscriptionAccount[]>
}

export function assertMagpieLoginAgent(agent: string): string {
  const value = agent.trim().toLowerCase()
  if (!LOGIN_AGENT_PATTERN.test(value) || value.startsWith('-')) {
    throw new Error(`Invalid login agent: ${JSON.stringify(agent)}`)
  }
  return value
}

export function assertMagpieCopilotHost(host: string): string {
  const value = host.trim()
  if (!COPILOT_HOST_PATTERN.test(value) || value.startsWith('-')) {
    throw new Error(`Invalid Copilot enterprise host: ${JSON.stringify(host)}`)
  }
  return value
}

export function extractAuthSignals(rawLine: string): {
  line: string
  authUrl: string | null
  deviceCode: string | null
} {
  const plain = stripAnsiEscapeSequences(rawLine).trimEnd()
  const urlMatch = AUTH_URL_PATTERN.exec(plain)
  const codeMatch = DEVICE_CODE_PATTERN.exec(plain)
  return {
    line: redactMagpieSecrets(plain),
    authUrl: urlMatch ? urlMatch[0] : null,
    deviceCode: codeMatch ? codeMatch[0] : null
  }
}

export async function startMagpieAccountLoginStream(
  args: {
    agent: string
    host?: string
    signal?: AbortSignal
    emit: (event: MagpieAccountLoginEvent) => void
  },
  options: MagpieAccountLoginStreamOptions = {}
): Promise<() => void> {
  const safeAgent = assertMagpieLoginAgent(args.agent)
  const safeHost =
    args.host !== undefined && args.host.trim().length > 0
      ? assertMagpieCopilotHost(args.host)
      : undefined
  if (safeHost && safeAgent !== 'copilot') {
    throw new Error('Enterprise host is only supported for Copilot accounts.')
  }

  const binary = options.binaryPath ?? (await (options.findBinaryImpl ?? findMagpieBinary)())
  if (!binary) {
    throw new Error('Magpie CLI executable was not found on this machine.')
  }
  if (args.signal?.aborted) {
    return () => {}
  }

  const cliArgs = ['accounts', 'add', safeAgent]
  if (safeHost) {
    cliArgs.push('--host', safeHost)
  }

  const { child, terminate } = launchMagpieChild(
    {
      program: binary,
      args: cliArgs,
      stdio: ['ignore', 'pipe', 'pipe'],
      detached: process.platform !== 'win32'
    },
    options
  )

  let stopped = false
  let finished = false
  let partialStdout = ''
  let partialStderr = ''
  let lastErrorLine: string | null = null
  const timeoutMs = options.timeoutMs ?? LOGIN_TIMEOUT_MS

  const stop = (): void => {
    if (stopped) {
      return
    }
    stopped = true
    clearTimeout(timer)
    args.signal?.removeEventListener('abort', onAbort)
    void terminate()
  }

  const onAbort = (): void => {
    stop()
  }

  const timer = setTimeout(() => {
    if (!finished && !stopped) {
      finished = true
      args.emit({
        type: 'done',
        ok: false,
        message: 'Timed out waiting for Magpie sign-in to complete.'
      })
      stop()
    }
  }, timeoutMs)
  timer.unref?.()
  args.signal?.addEventListener('abort', onAbort, { once: true })

  const emitLine = (rawLine: string, isStderr: boolean): void => {
    const trimmed = rawLine.trimEnd()
    if (trimmed.trim().length === 0) {
      return
    }
    const signal = extractAuthSignals(trimmed)
    if (isStderr && signal.line.trim().length > 0) {
      lastErrorLine = signal.line.trim()
    }
    if (signal.line.trim().length > 0) {
      args.emit({
        type: 'output',
        line: signal.line,
        authUrl: signal.authUrl,
        deviceCode: signal.deviceCode
      })
    }
  }

  const handleChunk = (chunk: Buffer | string, isStderr: boolean): void => {
    if (stopped || finished) {
      return
    }
    const prev = isStderr ? partialStderr : partialStdout
    const text = prev + chunk.toString()
    const parts = text.split(/\r?\n/)
    const nextPartial = parts.pop() ?? ''
    if (isStderr) {
      partialStderr = nextPartial
    } else {
      partialStdout = nextPartial
    }
    for (const part of parts) {
      emitLine(part, isStderr)
    }
  }

  args.emit({ type: 'started', agent: safeAgent })

  child.stdout?.on('data', (chunk: Buffer | string) => handleChunk(chunk, false))
  child.stderr?.on('data', (chunk: Buffer | string) => handleChunk(chunk, true))
  child.once('error', (error) => {
    if (finished || stopped) {
      return
    }
    finished = true
    clearTimeout(timer)
    args.signal?.removeEventListener('abort', onAbort)
    args.emit({
      type: 'done',
      ok: false,
      message: redactMagpieSecrets(error instanceof Error ? error.message : String(error))
    })
  })
  child.once('close', (code) => {
    if (!stopped) {
      if (partialStdout.trim().length > 0) {
        emitLine(partialStdout, false)
      }
      if (partialStderr.trim().length > 0) {
        emitLine(partialStderr, true)
      }
    }
    partialStdout = ''
    partialStderr = ''
    if (finished || stopped) {
      return
    }
    finished = true
    clearTimeout(timer)
    args.signal?.removeEventListener('abort', onAbort)
    if (code === 0) {
      const fetchAccounts =
        options.listAccountsImpl ??
        (() =>
          listMagpieAccounts(undefined, {
            binaryPath: options.binaryPath,
            findBinaryImpl: options.findBinaryImpl
          }))
      void fetchAccounts()
        .then((accounts) => {
          args.emit({
            type: 'done',
            ok: true,
            message: 'Account signed in.',
            accounts
          })
        })
        .catch(() => {
          args.emit({
            type: 'done',
            ok: true,
            message: 'Account signed in.'
          })
        })
      return
    }
    args.emit({
      type: 'done',
      ok: false,
      message: lastErrorLine ?? `magpie accounts add exited with code ${code ?? 'unknown'}`
    })
  })

  return stop
}
