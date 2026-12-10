// The workspace's Vitest discovers config and test locations. Run only the exact module ID it reports.
const runExactVitest = String.raw`
import { pathToFileURL } from 'node:url'
const [entry, file, line, pattern, config] = process.argv.slice(1)
const { createVitest } = await import(pathToFileURL(entry).href)
const context = await createVitest('test', {
  ...(config ? { config } : {}), watch: false, ui: false, includeTaskLocation: true, testNamePattern: new RegExp(pattern)
})
try {
  const normalize = (path) => process.platform === 'win32' ? path.replaceAll('\\', '/').toLowerCase() : path
  const specs = (await context.globTestSpecifications([file + ':' + line]))
    .filter((spec) => normalize(spec.moduleId) === normalize(file) && spec.pool !== 'typescript')
  if (specs.length !== 1) throw new Error('The file must belong to exactly one Vitest project for a source test run.')
  await (context.standalone ? context.standalone() : context.init())
  const { testModules } = await context.runTestSpecifications(specs)
  const executed = testModules.flatMap((module) => Array.from(module.children.allTests()))
    .filter((test) => ['passed', 'failed'].includes(test.result().state))
  if (executed.length !== 1 && !process.exitCode) throw new Error('Vitest did not report exactly one executed test.')
} finally {
  await context.close()
}
`

export function exactVitestArgs(
  entry: string,
  file: string,
  line: number,
  pattern: string,
  config?: string
): string[] {
  return [
    '--input-type=module',
    '--eval',
    runExactVitest,
    '--',
    entry,
    file,
    String(line),
    pattern,
    ...(config ? [config] : [])
  ]
}

export function describeVitestSourceCommand(args: string[], output: string): string {
  return args[2] === runExactVitest && output.includes(runExactVitest.trim())
    ? ` Vitest ${args[5]}:${args[6]}\n\n`
    : output
}
