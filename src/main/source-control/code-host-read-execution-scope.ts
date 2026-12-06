import { createHash } from 'node:crypto'

export function codeHostReadExecutionScope<T extends object>(
  options: T & { env?: NodeJS.ProcessEnv; admissionTier?: unknown },
  environment: NodeJS.ProcessEnv = options.env ?? process.env
): string {
  const { admissionTier: _admissionTier, ...executionOptions } = options
  // gh wrappers and credential selection can depend on cwd and the inherited environment.
  return createHash('sha256')
    .update(
      // ast-grep-ignore: no-cwd-relative-helper-resolution -- hashes the host cwd into a cache key; never resolves file paths.
      JSON.stringify([
        executionOptions,
        process.cwd(),
        Object.entries(environment).sort(([a], [b]) => a.localeCompare(b, 'en'))
      ])
    )
    .digest('hex')
}
