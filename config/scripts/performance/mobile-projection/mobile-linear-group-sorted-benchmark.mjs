import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { performance } from 'node:perf_hooks'
import { buildCounterbalancedSchedule } from '../measurement/counterbalanced-benchmark-schedule.mjs'
import { createMobileProjectionLoader } from './mobile-projection-loader.mjs'

const baseline = process.argv[2]
if (!baseline) {
  throw new Error(
    'Usage: node config/scripts/performance/mobile-projection/mobile-linear-group-sorted-benchmark.mjs <baseline-ref>'
  )
}
const originalFile = 'mobile/src/tasks/mobile-tasks-reviewer-linear.ts'
const load = createMobileProjectionLoader(originalFile)
const file = 'mobile/src/tasks/item-detail/mobile-tasks-reviewer-linear.ts'
const original = await load(
  originalFile,
  execFileSync('git', ['show', `${baseline}:${originalFile}`], {
    encoding: 'utf8',
    windowsHide: true
  })
)
const current = await load(file, readFileSync(file, 'utf8'))
const sorterRef = process.argv[3]
const sorter = sorterRef
  ? await load(
      originalFile,
      execFileSync('git', ['show', `${sorterRef}:${originalFile}`], {
        encoding: 'utf8',
        windowsHide: true
      })
    )
  : original
const results = []
for (const count of [25, 200, 1000]) {
  const items = Array.from({ length: count }, (_, i) => ({
    id: `item-${i}`,
    identifier: `ENG-${(i * 37) % count}`,
    updatedAt: new Date(1700000000000 - i * 100000).toISOString(),
    priority: i % 5,
    state: { name: `state-${i % 4}`, color: 'red' },
    team: { id: `team-${i % 3}`, name: 'Team' },
    assignee: null
  }))
  for (const order of ['identifier', 'updated', 'priority']) {
    const run = (arm) => {
      const sorted = sorter.sortLinearIssues
        ? sorter.sortLinearIssues(items, order)
        : [...items].sort((a, b) => sorter.compareLinearIssues(a, b, order))
      return arm === 'before'
        ? [
            sorter.groupLinearIssues(sorted, 'none', order),
            sorter.groupLinearIssues(sorted, 'status', order)
          ]
        : [
            current.groupSortedLinearIssues(sorted, 'none'),
            current.groupSortedLinearIssues(sorted, 'status')
          ]
    }
    assert.deepEqual(run('after'), run('before'))
    for (let i = 0; i < 10; i++) {
      run('before')
      run('after')
    }
    const samples = { before: [], after: [] }
    for (const pair of buildCounterbalancedSchedule(8, 'before', 'after')) {
      for (const arm of pair) {
        global.gc?.()
        const start = performance.now()
        for (let i = 0; i < 10; i++) {
          run(arm)
        }
        samples[arm].push((performance.now() - start) / 10)
      }
    }
    results.push({ count, order, samples })
  }
}
console.log(JSON.stringify({ baseline, sorterRef, node: process.version, results }, null, 2))
