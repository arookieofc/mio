import { runProcess } from '@mio/process-host'
import { expect, it, vi } from 'vitest'
import { runOpenCodeReview } from './open-code-review-runner'

vi.mock('@mio/process-host', () => ({ runProcess: vi.fn() }))

it.each([
  ['empty report', '', 'inconclusive'],
  ['progress only', 'Review started', 'inconclusive'],
  ['clean summary', 'No blocking issues.', 'pass'],
  ['explicit request', 'Needs changes: handle the missing entry.', 'needs_changes'],
  ['contradictory report', 'Needs changes\nNo blocking issues.', 'inconclusive']
])('%s', async (_scenario, stdout, expected) => {
  vi.mocked(runProcess).mockResolvedValueOnce({
    code: 0,
    signal: null,
    stdout,
    stderr: '',
    timedOut: false
  })
  expect((await runOpenCodeReview({ workdir: '.' })).verdict).toBe(expected)
})

it.each([
  { stdout: '', stderr: 'Verdict: pass' },
  { code: 1 },
  { timedOut: true },
  { outputTruncated: true }
])('withholds acceptance from incomplete process evidence %j', async (result) => {
  vi.mocked(runProcess).mockResolvedValueOnce({
    code: 0,
    signal: null,
    stdout: 'Verdict: pass',
    stderr: '',
    timedOut: false,
    ...result
  })
  expect((await runOpenCodeReview({ workdir: '.' })).verdict).toBe('inconclusive')
})
