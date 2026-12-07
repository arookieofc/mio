import { dirname, resolve } from 'node:path'
import { build } from 'esbuild'

export function createMobileProjectionLoader(originalFile) {
  return async (file, contents) => {
    const result = await build({
      stdin: {
        contents,
        sourcefile: resolve(file),
        loader: 'ts',
        resolveDir: dirname(resolve(file))
      },
      bundle: true,
      platform: 'node',
      format: 'esm',
      write: false,
      logLevel: 'silent',
      tsconfigRaw: {},
      plugins: [
        {
          name: 'theme-only',
          setup(bundler) {
            bundler.onResolve({ filter: /mobile-tasks-dependencies$/ }, () => ({
              path: resolve('mobile/src/theme/mobile-theme.ts')
            }))
            const relocatedImports = new Map([
              [
                resolve('mobile/src/tasks/mobile-tasks-hosted-review'),
                resolve('mobile/src/tasks/hosted-review/mobile-tasks-hosted-review.ts')
              ],
              [
                resolve('mobile/src/tasks/mobile-tasks-item-mapping'),
                resolve('mobile/src/tasks/item-detail/mobile-tasks-item-mapping.ts')
              ]
            ])
            bundler.onResolve({ filter: /^\./ }, (args) => {
              if (args.importer !== resolve(originalFile)) {
                return
              }
              const target = relocatedImports.get(resolve(args.resolveDir, args.path))
              return target ? { path: target } : undefined
            })
          }
        }
      ]
    })
    return await import(
      `data:text/javascript;base64,${Buffer.from(result.outputFiles[0].text).toString('base64')}`
    )
  }
}
