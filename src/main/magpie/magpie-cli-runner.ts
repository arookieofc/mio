import { runProcess } from '@mio/process-host'
import type { ProcessResult } from '@mio/process-host/process-spec'
import { stripAnsiEscapeSequences } from '../../shared/terminal/protocol/escape/ansi-escape-sequences'
import { findMagpieBinary } from './magpie-discovery'
import { redactMagpieSecrets } from './magpie-secret-redaction'

const CLI_TIMEOUT_MS = 15000
const DEFAULT_MAX_OUTPUT_BYTES = 256 * 1024

export type MagpieCliRunResult = {
  code: number | null
  stdout: string
  stderr: string
  timedOut: boolean
}

export type MagpieCliOptions = {
  binaryPath?: string
  findBinaryImpl?: () => Promise<string | null>
  runImpl?: (program: string, args: string[], input?: string) => Promise<MagpieCliRunResult>
  timeoutMs?: number
  input?: string
  maxOutputBytes?: number
}

async function runMagpieProcess(
  program: string,
  args: string[],
  timeoutMs: number,
  input?: string,
  maxOutputBytes = DEFAULT_MAX_OUTPUT_BYTES
): Promise<MagpieCliRunResult> {
  const result: ProcessResult = await runProcess({
    program,
    args,
    timeoutMs,
    maxOutputBytes,
    ...(input !== undefined ? { input } : {})
  })
  return {
    code: result.code,
    stdout: result.stdout,
    stderr: result.stderr,
    timedOut: result.timedOut
  }
}

export async function runMagpieCli(args: string[], options: MagpieCliOptions): Promise<string> {
  const binary = options.binaryPath ?? (await (options.findBinaryImpl ?? findMagpieBinary)())
  if (!binary) {
    throw new Error('Magpie CLI executable was not found on this machine.')
  }
  const timeoutMs = options.timeoutMs ?? CLI_TIMEOUT_MS
  const maxOutputBytes = options.maxOutputBytes ?? DEFAULT_MAX_OUTPUT_BYTES
  const run =
    options.runImpl ??
    ((program: string, argv: string[], stdin?: string) =>
      runMagpieProcess(program, argv, timeoutMs, stdin, maxOutputBytes))
  const result = await run(binary, args, options.input)
  if (result.timedOut) {
    throw new Error(`Magpie CLI timed out while running: magpie ${args.join(' ')}`)
  }
  const stdout = stripAnsiEscapeSequences(result.stdout)
  const stderr = stripAnsiEscapeSequences(result.stderr).trim()
  if (result.code !== 0) {
    const rawDetail = stderr || stdout.trim()
    const detail = rawDetail ? redactMagpieSecrets(rawDetail) : ''
    throw new Error(
      detail ? `magpie ${args.join(' ')} failed: ${detail}` : `magpie exited ${result.code}`
    )
  }
  return stdout
}
