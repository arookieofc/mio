import { performance } from 'node:perf_hooks'
import { medianBenchmarkSamples } from '../measurement/benchmark-sample-summary.mjs'
import { buildCounterbalancedSchedule } from '../measurement/counterbalanced-benchmark-schedule.mjs'

export function measureMarkdownCommentScan(invoke, iterations) {
  function run(arm) {
    global.gc?.()
    const start = performance.now()
    const cpuStart = process.cpuUsage()
    for (let i = 0; i < iterations; i++) {
      invoke(arm)
    }
    const cpu = process.cpuUsage(cpuStart)
    return {
      ms: (performance.now() - start) / iterations,
      cpuMs: (cpu.user + cpu.system) / 1000 / iterations
    }
  }
  run('before')
  run('after')
  const samples = { before: [], after: [] }
  for (const pair of buildCounterbalancedSchedule(10, 'before', 'after')) {
    for (const arm of pair) {
      samples[arm].push(run(arm))
    }
  }
  return {
    beforeCpuMs: medianBenchmarkSamples(samples.before.map((sample) => sample.cpuMs)),
    afterCpuMs: medianBenchmarkSamples(samples.after.map((sample) => sample.cpuMs)),
    beforeMs: medianBenchmarkSamples(samples.before.map((sample) => sample.ms)),
    afterMs: medianBenchmarkSamples(samples.after.map((sample) => sample.ms)),
    samples
  }
}
