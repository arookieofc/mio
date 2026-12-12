import type { MagpieLogStreamEvent } from '../../shared/magpie/magpie-types'
import { stripAnsiEscapeSequences } from '../../shared/terminal/protocol/escape/ansi-escape-sequences'
import { launchMagpieChild, type MagpieSpawnOptions } from './magpie-child-process'
import { findMagpieBinary } from './magpie-discovery'
import { clampMagpieLogLines } from './magpie-logs'
import { redactMagpieSecrets } from './magpie-secret-redaction'

export type MagpieLogStreamOptions = MagpieSpawnOptions

export async function startMagpieLogStream(
  args: {
    lines?: number
    signal?: AbortSignal
    emit: (event: MagpieLogStreamEvent) => void
  },
  options: MagpieLogStreamOptions = {}
): Promise<() => void> {
  const binary = options.binaryPath ?? (await (options.findBinaryImpl ?? findMagpieBinary)())
  if (!binary) {
    throw new Error('Magpie CLI executable was not found on this machine.')
  }
  if (args.signal?.aborted) {
    return () => {}
  }

  const clamped = clampMagpieLogLines(args.lines)
  const { child, terminate } = launchMagpieChild(
    {
      program: binary,
      args: ['log', '-f', '-n', String(clamped)],
      stdio: ['ignore', 'pipe', 'pipe'],
      detached: process.platform !== 'win32'
    },
    options
  )

  let stopped = false
  let partial = ''
  let lastError = ''

  const stop = (): void => {
    if (stopped) {
      return
    }
    stopped = true
    args.signal?.removeEventListener('abort', onAbort)
    void terminate()
  }

  const onAbort = (): void => stop()
  args.signal?.addEventListener('abort', onAbort, { once: true })

  const flushLines = (text: string): void => {
    const combined = partial + text
    const segments = combined.split(/\r?\n/)
    partial = segments.pop() ?? ''
    const cleaned = segments
      .map((line) => redactMagpieSecrets(stripAnsiEscapeSequences(line).trimEnd()))
      .filter((line) => line.trim().length > 0)
    if (cleaned.length > 0) {
      args.emit({ type: 'lines', lines: cleaned })
    }
  }

  args.emit({ type: 'ready' })

  child.stdout?.on('data', (chunk: Buffer | string) => {
    if (!stopped) {
      flushLines(chunk.toString())
    }
  })
  child.stderr?.on('data', (chunk: Buffer | string) => {
    const trimmed = redactMagpieSecrets(stripAnsiEscapeSequences(chunk.toString()).trim())
    if (trimmed.length > 0) {
      lastError = trimmed
    }
  })
  child.once('error', (error) => {
    if (stopped) {
      return
    }
    stopped = true
    args.signal?.removeEventListener('abort', onAbort)
    args.emit({
      type: 'error',
      message: redactMagpieSecrets(error instanceof Error ? error.message : String(error))
    })
    args.emit({ type: 'end' })
  })
  child.once('close', (code) => {
    if (!stopped && partial.trim().length > 0) {
      const line = redactMagpieSecrets(stripAnsiEscapeSequences(partial).trimEnd())
      partial = ''
      if (line.trim().length > 0) {
        args.emit({ type: 'lines', lines: [line] })
      }
    }
    if (stopped) {
      return
    }
    stopped = true
    args.signal?.removeEventListener('abort', onAbort)
    if (code !== null && code !== 0) {
      args.emit({
        type: 'error',
        message: lastError || `magpie log -f exited with code ${code}`
      })
    }
    args.emit({ type: 'end' })
  })

  return stop
}
