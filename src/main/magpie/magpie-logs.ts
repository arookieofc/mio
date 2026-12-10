import { runMagpieCli, type MagpieCliOptions } from './magpie-cli-runner'
import { redactMagpieSecrets } from './magpie-secret-redaction'

export type MagpieLogsOptions = MagpieCliOptions

const LOGS_TIMEOUT_MS = 15000
const MIN_LINES = 1
const MAX_LINES = 200

export function clampMagpieLogLines(lines: number | undefined): number {
  if (typeof lines !== 'number' || !Number.isFinite(lines)) {
    return 50
  }
  return Math.min(MAX_LINES, Math.max(MIN_LINES, Math.floor(lines)))
}

export function parseMagpieLogLines(output: string): string[] {
  return output
    .split(/\r?\n/)
    .map((line) => redactMagpieSecrets(line.trimEnd()))
    .filter((line) => line.trim().length > 0)
}

export async function readMagpieLogs(
  lines: number,
  options: MagpieLogsOptions = {}
): Promise<string[]> {
  const clamped = clampMagpieLogLines(lines)
  const output = await runMagpieCli(['log', '-n', String(clamped)], {
    ...options,
    timeoutMs: LOGS_TIMEOUT_MS
  })
  return parseMagpieLogLines(output)
}
