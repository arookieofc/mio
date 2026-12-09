import { spawnSync } from 'node:child_process'
import { existsSync } from 'node:fs'
import nodeModule from 'node:module'
import { fileURLToPath } from 'node:url'

export function registerBenchmarkTypeScriptImports(filename) {
  // Several production TypeScript imports use enums, which strip-only Node rejects.
  if (!process.execArgv.includes('--experimental-transform-types')) {
    const result = spawnSync(
      process.execPath,
      ['--experimental-transform-types', '--no-warnings', filename],
      { stdio: 'inherit' }
    )
    process.exit(result.status ?? 1)
  }
  return nodeModule.registerHooks({
    resolve(specifier, context, nextResolve) {
      if (specifier.startsWith('.') && !/\.[cm]?[jt]s$/.test(specifier) && context.parentURL) {
        const candidate = new URL(`${specifier}.ts`, context.parentURL)
        if (existsSync(fileURLToPath(candidate))) {
          return { url: candidate.href, shortCircuit: true }
        }
      }
      return nextResolve(specifier, context)
    }
  })
}
