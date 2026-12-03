import { build } from 'esbuild'
import { join } from 'node:path'
import { MIOD_LINEAR_SDK_ENTRY } from '../../../../src/shared/remote-runtime/miod-distribution/miod-artifacts.ts'
import { MIOD_SERVER_BUILD_TARGET } from './miod-entry-build.mjs'

// Bundle @linear/sdk into one CJS file for lazy require: copying would expose chunk names that change each release.
export async function stageMiodLinearSdk(root, outputDir) {
  await build({
    stdin: {
      contents: "module.exports = require('@linear/sdk')",
      resolveDir: root,
      sourcefile: 'miod-linear-sdk-entry.js'
    },
    bundle: true,
    platform: 'node',
    target: MIOD_SERVER_BUILD_TARGET,
    format: 'cjs',
    outfile: join(outputDir, MIOD_LINEAR_SDK_ENTRY),
    minify: true,
    sourcemap: false,
    logLevel: 'error'
  })
}
