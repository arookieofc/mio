import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
import { dirname, resolve } from 'node:path'
import { build } from 'esbuild'

const historicalFile = 'src/renderer/src/components/editor/markdown-rich-mode.ts'
const file = 'src/renderer/src/components/editor/markdown/render-mode/markdown-rich-mode.ts'

async function load(contents, sourceFile, identityRoundTrip) {
  const result = await build({
    stdin: { contents, loader: 'ts', resolveDir: dirname(resolve(sourceFile)) },
    bundle: true,
    platform: 'node',
    format: 'esm',
    write: false,
    plugins: [
      {
        name: 'cached-round-trip',
        setup(bundler) {
          const historicalDependencies = new Map([
            [
              './markdown-frontmatter',
              resolve(
                'src/renderer/src/components/editor/markdown/source-scanning/markdown-frontmatter.ts'
              )
            ],
            [
              './markdown-rich-size-limit',
              resolve(
                'src/renderer/src/components/editor/markdown/render-mode/markdown-rich-size-limit.ts'
              )
            ]
          ])
          bundler.onResolve({ filter: /^\.\// }, (args) => {
            if (sourceFile !== historicalFile || args.importer !== '<stdin>') {
              return
            }
            const resolvedPath = historicalDependencies.get(args.path)
            return resolvedPath ? { path: resolvedPath } : undefined
          })
          bundler.onResolve({ filter: /markdown-round-trip$|^@\/i18n\/i18n$/ }, (args) => ({
            path: args.path,
            namespace: 'bench'
          }))
          bundler.onLoad({ filter: /.*/, namespace: 'bench' }, (args) => ({
            contents: args.path.endsWith('markdown-round-trip')
              ? `export const getRichMarkdownRoundTripOutput = ${
                  identityRoundTrip
                    ? '(content) => content'
                    : '() => { throw new Error("unexpected editor round trip") }'
                }
                export const getRichMarkdownPassthroughOutput = () => { throw new Error("unexpected editor passthrough") }
                export const hasRichMarkdownReferenceDefinition = () => { throw new Error("unexpected reference definition check") }`
              : 'export const translate = (_key, fallback) => fallback',
            loader: 'js'
          }))
        }
      }
    ]
  })
  return import(
    `data:text/javascript;base64,${Buffer.from(result.outputFiles[0].text).toString('base64')}`
  )
}

export async function loadRichMarkdownBenchmarkArms({
  baseline,
  identityRoundTrip,
  windowsHide = false
}) {
  return {
    before: await load(
      execFileSync('git', ['show', `${baseline}:${historicalFile}`], {
        encoding: 'utf8',
        windowsHide
      }),
      historicalFile,
      identityRoundTrip
    ),
    after: await load(readFileSync(file, 'utf8'), file, identityRoundTrip)
  }
}
