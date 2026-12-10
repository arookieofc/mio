import { expect, it } from 'vitest'
import { readOpenCodeReview } from './open-code-review-report'

const file = { item_id: 'a', path: 'duration.ts' }
const coverage = {
  selected: [file],
  completed: [file],
  failed: [],
  waived: [],
  reused: [],
  excluded: []
}
const manifest = {
  schema_version: 'ocr.run-manifest/v1',
  operation: 'review',
  terminal_state: 'complete',
  input: { mode: 'workspace' },
  run_id: 'review-1',
  coverage
}
const clean = { status: 'complete', summary: { comments: 0 }, comments: null, manifest }
const processResult = {
  code: 0,
  signal: null,
  stdout: JSON.stringify(clean),
  stderr: '',
  timedOut: false
}

it('accepts a completed review of selected files, and surfaces an actionable finding', () => {
  expect(readOpenCodeReview(processResult).verdict).toBe('pass')
  const comments = [
    { path: 'duration.ts', start_line: 3, content: 'Multiply by 60.', severity: 'high' }
  ]
  const result = readOpenCodeReview({
    ...processResult,
    stdout: JSON.stringify({ ...clean, comments, summary: { comments: 1 } })
  })
  expect(result.verdict).toBe('needs_changes')
  expect(result.report).toContain('duration.ts:3 [high] Multiply by 60.')
})

it('requires a range review to match its requested base', () => {
  expect(readOpenCodeReview(processResult, 'main').verdict).toBe('inconclusive')
  const stdout = JSON.stringify({
    ...clean,
    manifest: { ...manifest, input: { mode: 'range', requested_from: 'main' } }
  })
  expect(readOpenCodeReview({ ...processResult, stdout }, 'main').verdict).toBe('pass')
})

it.each([
  ['default_path', 'pass'],
  ['too_large', 'inconclusive']
])('records the reason for an excluded change (%s)', (exclude_reason, expected) => {
  const excluded = [{ path: 'other.ts', exclude_reason }]
  const stdout = JSON.stringify({
    ...clean,
    manifest: { ...manifest, coverage: { ...coverage, excluded } }
  })
  const result = readOpenCodeReview({ ...processResult, stdout })
  expect(result.verdict).toBe(expected)
  expect(result.report).toContain(`other.ts (${exclude_reason})`)
})

it.each([
  '',
  'No blocking issues.',
  JSON.stringify({ status: 'skipped', comments: [] }),
  JSON.stringify({ ...clean, status: 'partial' }),
  JSON.stringify({
    ...clean,
    manifest: { ...manifest, coverage: { ...coverage, waived: [file], completed: [] } }
  }),
  JSON.stringify({
    ...clean,
    manifest: { ...manifest, coverage: { ...coverage, completed: [{ ...file, item_id: 'b' }] } }
  }),
  JSON.stringify({ ...clean, summary: { comments: 1 } })
])('withholds acceptance without a complete and consistent review', (stdout) => {
  expect(readOpenCodeReview({ ...processResult, stdout }).verdict).toBe('inconclusive')
})

it.each([
  { code: 1 },
  { timedOut: true },
  { outputTruncated: true },
  { stdout: '', stderr: JSON.stringify(clean) }
])('requires successful completion and a complete stdout report', (override) => {
  expect(readOpenCodeReview({ ...processResult, ...override }).verdict).toBe('inconclusive')
})
