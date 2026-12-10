import assert from 'node:assert/strict'
import { extname, relative, resolve, sep } from 'node:path'
import { runProcessSync } from '@mio/process-host'

export function runBenchmarkGit(root, args) {
  return runProcessSync({
    program: 'git',
    args,
    cwd: root,
    timeoutMs: 10_000,
    maxOutputBytes: 1024 * 1024,
    env: { ...process.env, MIO_BACKGROUND_LAUNCH: '1' }
  })
}

export function listBenchmarkModulePaths(root, commit, modulePaths) {
  const listed = runBenchmarkGit(root, ['ls-tree', '--name-only', commit, '--', ...modulePaths])
  assert.equal(listed.code, 0, listed.stderr)
  assert.equal(listed.outputTruncated, false)
  return new Set(listed.stdout.trim().split('\n'))
}

export function resolvePinnedBenchmarkSource(root, commit) {
  const resolved = new Map()
  const extensions = ['.tsx', '.ts', '.jsx', '.js', '.css', '.json']
  return ({ resolveDir, path }) => {
    if (typeof commit !== 'string') {
      return undefined
    }
    const target = relative(root, resolve(resolveDir, path)).split(sep).join('/')
    if (!target.startsWith('src/')) {
      return undefined
    }
    if (!resolved.has(target)) {
      const candidates = extname(target)
        ? [target]
        : [
            ...extensions.map((extension) => target + extension),
            ...extensions.map((extension) => `${target}/index${extension}`)
          ]
      const paths = listBenchmarkModulePaths(root, commit, candidates)
      const modulePath = candidates.find((candidate) => paths.has(candidate))
      assert(modulePath, `Pinned benchmark source is absent: ${commit}:${target}`)
      resolved.set(target, resolve(root, modulePath))
    }
    return { path: resolved.get(target) }
  }
}
