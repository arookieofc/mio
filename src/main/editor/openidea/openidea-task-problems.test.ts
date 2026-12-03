import { join, resolve } from 'node:path'
import { expect, it } from 'vitest'
import { compileProblemMatchers } from './openidea-problem-matcher'
import { TaskProblems } from './openidea-task-problems'

it('keeps watcher cycles and output streams separate and invalidates old source indices', () => {
  const root = resolve('project'),
    cwd = join(root, 'src')
  const { matchers, warnings } = compileProblemMatchers('$tsc-watch', root, cwd)
  expect(warnings).toEqual([])
  const results = new TaskProblems()
  const cycles: boolean[] = []
  const stream = results.listen(matchers, (errors) => cycles.push(errors))
  stream.write('Compiling\npart (a).ts(7,', 'stderr')
  stream.write('part (a).ts(9,4): error TS2322: command echo\n', 'system')
  stream.write('ordinary console output\n', 'stdout')
  stream.write('13): \x1b[31merror TS2322: wrong type\x1b[0m\r\n', 'stderr')
  stream.write('Found 1 error. Watching for file changes.\n', 'stdout')
  expect([...results.items.values()]).toEqual([
    {
      index: 0,
      relativePath: 'src/part (a).ts',
      line: 7,
      column: 13,
      severity: 'error',
      source: 'tsc',
      code: 'TS2322',
      message: 'wrong type'
    }
  ])
  stream.write('File change detected. Starting incremental compilation...\n', 'stdout')
  expect(results.items.get(0)).toBeUndefined()
  stream.write('../../outside.ts(1,1): error TS2322: outside\n', 'stderr')
  stream.write('Found 0 errors. Watching for file changes.\n', 'stdout')
  expect([...results.items.values()]).toEqual([])
  expect(cycles).toEqual([true, false])
  stream.write('x'.repeat(17000), 'stdout')
  stream.write('bad.ts(1,1): error TS2322: tail of oversized line\n', 'stdout')
  stream.write('part (a).ts:8:2 - error TS2322: new type', 'stderr')
  stream.finish()
  expect([...results.items.keys()]).toEqual([1])
  expect(results.items.get(1)).toMatchObject({
    relativePath: 'src/part (a).ts',
    line: 8,
    column: 2,
    message: 'new type'
  })
})
