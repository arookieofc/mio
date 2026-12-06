import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { performance } from 'node:perf_hooks'
import { buildCounterbalancedSchedule } from '../measurement/counterbalanced-benchmark-schedule.mjs'
import { createMobileProjectionLoader } from './mobile-projection-loader.mjs'

const baseline = process.argv[2]
if (!baseline) {
  throw new Error(
    'Usage: node config/scripts/performance/mobile-projection/mobile-linear-sort-benchmark.mjs <baseline-ref>'
  )
}
const originalFile = 'mobile/src/tasks/mobile-tasks-reviewer-linear.ts'
const load = createMobileProjectionLoader(originalFile)
const file = 'mobile/src/tasks/item-detail/mobile-tasks-reviewer-linear.ts'
const before = await load(
  originalFile,
  execFileSync('git', ['show', `${baseline}:${originalFile}`], { encoding: 'utf8' })
)
const after = await load(file, readFileSync(file, 'utf8'))
const results = []
for (const count of [0, 1, 25, 200, 1000]) {
  const items = Array.from({ length: count }, (_, index) => ({
    id: `item-${index}`,
    identifier: `ENG-${(index * 37) % Math.max(1, count)}`,
    updatedAt: new Date(1700000000000 - index * 100000).toISOString(),
    priority: index % 5
  }))
  for (const sort of ['updated', 'identifier', 'priority']) {
    const arms = {
      before: () => [...items].sort((a, b) => before.compareLinearIssues(a, b, sort)),
      after: () => after.sortLinearIssues(items, sort)
    }
    assert.deepEqual(arms.after(), arms.before())
    const iterations = count < 100 ? 100 : 10
    function run(arm) {
      const start = performance.now()
      for (let i = 0; i < iterations; i++) {
        arms[arm]()
      }
      return (performance.now() - start) / iterations
    }
    const samples = { before: [], after: [] }
    run('before')
    run('after')
    for (const pair of buildCounterbalancedSchedule(10, 'before', 'after')) {
      for (const arm of pair) {
        samples[arm].push(run(arm))
      }
    }
    function median(values) {
      const sorted = [...values].sort((a, b) => a - b)
      return (sorted[4] + sorted[5]) / 2
    }
    const dateParses = {}
    const nativeParse = Date.parse
    for (const arm of ['before', 'after']) {
      let calls = 0
      Date.parse = (value) => {
        calls++
        return nativeParse(value)
      }
      try {
        arms[arm]()
      } finally {
        Date.parse = nativeParse
      }
      dateParses[arm] = calls
    }
    results.push({
      count,
      sort,
      dateParses,
      beforeMs: median(samples.before),
      afterMs: median(samples.after),
      samples
    })
  }
}
console.log(
  JSON.stringify({ baseline, node: process.version, platform: process.platform, results }, null, 2)
)
