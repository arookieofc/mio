import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { dirname, relative, resolve, sep } from 'node:path'
import { performance } from 'node:perf_hooks'
import { build } from 'esbuild'
import { buildCounterbalancedSchedule } from '../measurement/counterbalanced-benchmark-schedule.mjs'
import {
  listBenchmarkModulePaths,
  resolvePinnedBenchmarkSource,
  runBenchmarkGit
} from '../measurement/pinned-benchmark-source.mjs'

const CURRENT_FILE = 'src/main/plugins/commands/plugin-command-registry.ts'
const LEGACY_FILE = 'src/main/plugins/plugin-command-registry.ts'

function readPinnedSource(root, commit, file) {
  const result = runBenchmarkGit(root, ['show', `${commit}:${file}`])
  assert.equal(result.code, 0, result.stderr)
  assert.equal(result.outputTruncated, false, file)
  return result.stdout
}

async function load(root, file, contents, commit) {
  const result = await build({
    stdin: { contents, loader: 'ts', resolveDir: dirname(resolve(root, file)) },
    bundle: true,
    platform: 'node',
    format: 'esm',
    write: false,
    logLevel: 'silent',
    tsconfigRaw: {},
    banner: {
      js: "import { createRequire as benchmarkRequire } from 'node:module'; import { resolve as benchmarkPath } from 'node:path'; const require = benchmarkRequire(benchmarkPath('package.json'));"
    },
    plugins: commit
      ? [
          {
            name: 'pinned-plugin-registry',
            setup(bundler) {
              bundler.onResolve({ filter: /^\./ }, resolvePinnedBenchmarkSource(root, commit))
              bundler.onLoad({ filter: /[/\\]src[/\\].*\.tsx?$/ }, ({ path }) => {
                const modulePath = relative(root, path).split(sep).join('/')
                if (!modulePath.startsWith('src/')) {
                  return undefined
                }
                return {
                  contents: readPinnedSource(root, commit, modulePath),
                  loader: modulePath.endsWith('.tsx') ? 'tsx' : 'ts',
                  resolveDir: dirname(path)
                }
              })
            }
          }
        ]
      : []
  })
  return (
    await import(
      `data:text/javascript;base64,${Buffer.from(result.outputFiles[0].text).toString('base64')}`
    )
  ).PluginCommandRegistry
}

export async function runPluginCommandRegistryBenchmark({
  usageFile,
  counts,
  createPlugins,
  describeCount
}) {
  const baseline = process.argv[2]
  if (!baseline) {
    throw new Error(`Usage: node ${usageFile} <baseline-ref>`)
  }
  const root = process.cwd()
  const revision = runBenchmarkGit(root, [
    'rev-parse',
    '--verify',
    '--end-of-options',
    `${baseline}^{commit}`
  ])
  assert.equal(revision.code, 0, revision.stderr)
  const commit = revision.stdout.trim()
  const files = listBenchmarkModulePaths(root, commit, [CURRENT_FILE, LEGACY_FILE])
  const file = [CURRENT_FILE, LEGACY_FILE].find((candidate) => files.has(candidate))
  assert(file, `Plugin command registry absent in baseline ${baseline}`)
  const before = await load(root, file, readPinnedSource(root, commit, file), commit)
  const after = await load(root, CURRENT_FILE, await readFile(resolve(root, CURRENT_FILE), 'utf8'))
  const results = []
  for (const count of counts) {
    const plugins = createPlugins(count)
    const arms = { before: new before(), after: new after() }
    for (const platform of ['darwin', 'linux', 'win32']) {
      for (const arm of Object.values(arms)) {
        arm.reconcile(plugins, () => true, {}, platform)
      }
      const snapshot = (registry) => ({
        active: registry.list(),
        previews: plugins.map((plugin) => registry.preview(plugin.pluginKey)),
        errors: plugins.map((plugin) => registry.error(plugin.pluginKey))
      })
      assert.deepEqual(snapshot(arms.after), snapshot(arms.before))
    }
    const iterations = 100
    function run(arm) {
      const start = performance.now()
      for (let i = 0; i < iterations; i++) {
        arms[arm].reconcile(plugins, () => true, {}, 'linux')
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
    results.push({
      ...describeCount(count),
      beforeMs: median(samples.before),
      afterMs: median(samples.after),
      samples
    })
  }
  console.log(
    JSON.stringify(
      { baseline, node: process.version, platform: process.platform, results },
      null,
      2
    )
  )
}
