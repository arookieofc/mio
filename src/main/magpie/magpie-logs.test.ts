import { describe, expect, it, vi } from 'vitest'
import type { MagpieCliRunResult } from './magpie-cli-runner'
import { clampMagpieLogLines, parseMagpieLogLines, readMagpieLogs } from './magpie-logs'
import { redactMagpieSecrets } from './magpie-secret-redaction'

const LOG_OUTPUT = [
  '2026/12/11 04:01:05 plugin check-in: API key …8346: GET https://api.deepai.org/deepai_code/theos?key=sk-live12345 → HTTP 403',
  '2026/12/11 04:36:43 responses socket ended: 130 turns',
  '',
  '2026/12/11 04:37:45 masking: the rules masked the rest alone'
].join('\n')

describe('redactMagpieSecrets', () => {
  it('masks bearer tokens, api keys and key query params', () => {
    expect(redactMagpieSecrets('Authorization: Bearer abcdef123456')).not.toContain('abcdef123456')
    expect(redactMagpieSecrets('key sk-proj-abcdef')).not.toContain('abcdef')
    expect(redactMagpieSecrets('?api_key=supersecretvalue')).not.toContain('supersecretvalue')
    expect(redactMagpieSecrets('…8346')).not.toContain('8346')
  })

  it('leaves ordinary text intact', () => {
    const plain = '2026/12/11 masking: the local model read 39 texts'
    expect(redactMagpieSecrets(plain)).toBe(plain)
  })
})

describe('parseMagpieLogLines', () => {
  it('drops blank lines and redacts secrets', () => {
    const lines = parseMagpieLogLines(LOG_OUTPUT)
    expect(lines).toHaveLength(3)
    expect(lines[0]).not.toContain('sk-live12345')
    expect(lines[0]).not.toContain('8346')
  })
})

describe('clampMagpieLogLines', () => {
  it('clamps to the supported 1..200 window', () => {
    expect(clampMagpieLogLines(undefined)).toBe(50)
    expect(clampMagpieLogLines(0)).toBe(1)
    expect(clampMagpieLogLines(999)).toBe(200)
  })
})

describe('readMagpieLogs', () => {
  it('runs log -n with clamped lines through argv-only execution', async () => {
    const calls: string[][] = []
    const runImpl = vi.fn(async (_program: string, args: string[]): Promise<MagpieCliRunResult> => {
      calls.push(args)
      return { code: 0, stdout: LOG_OUTPUT, stderr: '', timedOut: false }
    })
    const lines = await readMagpieLogs(500, { binaryPath: '/bin/magpie', runImpl })
    expect(calls).toEqual([['log', '-n', '200']])
    expect(lines).toHaveLength(3)
  })
})
