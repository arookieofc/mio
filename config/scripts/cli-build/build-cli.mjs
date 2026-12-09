import { writeFile } from 'node:fs/promises'
import { availableParallelism } from 'node:os'
import { createRequire } from 'node:module'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { runProcess } from '@mio/process-host'
import { renderBundledGuideModule } from '../skills/bundle-generation/generate-bundled-skill-guides.mjs'
import { describeProcessFailure } from '../tool-invocation/process-failure-message.mjs'
import { isDirectInvocation } from '../tool-invocation/script-entry-detection.mjs'
import { supportsTsrs } from '../typecheck/project-execution/tsrs-typecheck-compiler.mjs'
import {
  resolveProjectCompiler,
  resolveTypecheckBunExecutable,
  runTypecheckProjects,
  selectTypecheckCompiler
} from '../typecheck/project-execution/run-typecheck-projects-in-parallel.mjs'

const ROOT = fileURLToPath(new URL('../../..', import.meta.url))
const CONFIG = 'config/tsconfig.build.cli.json'

export async function buildCli({
  root = ROOT,
  outDir = 'out',
  check = runTypecheckProjects,
  execute = runProcess,
  compiler = process.env.MIO_CLI_BUILD_COMPILER ?? 'bun',
  resolveBunExecutable = resolveTypecheckBunExecutable
} = {}) {
  if (compiler !== 'bun' && compiler !== 'tsrs') {
    throw new Error(`Invalid MIO_CLI_BUILD_COMPILER: ${compiler}`)
  }
  const emitArguments = [
    '-p',
    CONFIG,
    '--outDir',
    outDir,
    '--composite',
    'false',
    '--incremental',
    'false'
  ]
  let args
  if (compiler === 'tsrs') {
    const manifest = createRequire(join(root, 'package.json')).resolve('tsrs/package.json')
    args = [join(dirname(manifest), 'bin', 'tsrs'), ...emitArguments, '--noEmitOnError']
  } else {
    const selection = selectTypecheckCompiler('bun', {
      root,
      resolveBunExecutable,
      fallbackHint: supportsTsrs() ? 'set MIO_CLI_BUILD_COMPILER=tsrs' : null
    })
    const failures = await check({
      ...selection,
      root,
      projects: [{ config: CONFIG, heapGib: 2 }],
      bunThreads: availableParallelism()
    })
    if (failures.length > 0) {
      throw failures[0]
    }
    // Bun checked this project. Use TypeScript's emitter without checking it twice.
    args = [resolveProjectCompiler(CONFIG, root), ...emitArguments, '--noCheck']
  }

  const result = await execute({
    program: process.execPath,
    args,
    cwd: root,
    stdio: 'inherit',
    timeoutMs: null
  })
  if (result.code !== 0) {
    const stage = compiler === 'tsrs' ? 'compilation' : 'emission'
    throw new Error(`CLI ${stage} failed: ${describeProcessFailure(result)}`)
  }
  await writeFile(
    resolve(root, outDir, 'cli/skills/bundled-skill-guides.js'),
    await renderBundledGuideModule(root)
  )
}

if (isDirectInvocation(import.meta.url, process.argv[1])) {
  try {
    await buildCli()
  } catch (error) {
    console.error(error.message)
    process.exitCode = 1
  }
}
