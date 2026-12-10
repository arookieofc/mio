import { expect, test } from 'vitest'
import { GoTestEvents } from './openidea-go-test-events'
import { goTestRunPattern, selectFailedGoTests } from './openidea-go-test-run'

test('only complete Go results identify failed subtests within their original package', () => {
  const packageName = 'example.org/project/core'
  const events = [
    { Action: 'start' },
    { Action: 'run', Test: 'TestTable' },
    { Action: 'run', Test: 'TestTable/escaped[|]' },
    { Action: 'output', Test: 'TestTable/escaped[|]', Output: 'check_test.go:14: mismatched\n' },
    { Action: 'fail', Test: 'TestTable/escaped[|]' },
    { Action: 'fail', Test: 'TestTable' },
    { Action: 'fail' }
  ].map((event) => `${JSON.stringify({ ...event, Package: packageName })}\n`)
  let console = ''
  const stream = new GoTestEvents((line) => {
    console += line
  })
  const lines = events.slice(0, -1).join('')
  stream.feed(lines.slice(0, 29))
  stream.feed(lines.slice(29))
  expect(stream.finish(1).complete).toBe(false)
  stream.feed(events.at(-1)!)
  const report = stream.finish(1)
  expect(report.complete).toBe(true)
  expect(report.cases.map((item) => item.name)).toEqual(['TestTable/escaped[|]'])
  expect(console).toBe('check_test.go:14: mismatched\n')

  const module = { cwd: '/project', path: 'example.org/project' }
  expect(selectFailedGoTests(module, report.cases)?.packages).toEqual([
    { packageName, tests: ['TestTable/escaped[|]'] }
  ])
  expect(selectFailedGoTests({ ...module, path: 'example.org/other' }, report.cases)).toBeNull()
  expect(goTestRunPattern(['TestTable/escaped[|]'])).toBe('^TestTable$/^escaped\\[\\|\\]$/a^')
})
