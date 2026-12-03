import { stat } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { readNodeFileWithinLimit } from '../../../shared/file-content/node-bounded-file-reader'
import { parseJsoncObject } from '../../../shared/workspace-setup/setup-script-import-parsers'
import { canonicalProjectPath } from './openidea-project-path'

export function typescriptTaskLabel(task: Record<string, unknown>) {
  if (task.type === 'typescript' && typeof task.tsconfig === 'string') {
    return `tsc: ${task.option === 'watch' ? 'watch' : 'build'} - ${task.tsconfig}`
  }
  return undefined
}

export async function typescriptTaskCommand(
  root: string,
  tsconfig: string,
  option: unknown,
  extra: string[]
) {
  if (option !== undefined && option !== 'watch') {
    throw new Error(`Unsupported TypeScript task option: ${String(option)}`)
  }
  const project = await canonicalProjectPath(root, tsconfig)
  const { buffer } = await readNodeFileWithinLimit(project, 512 * 1024, { regularFileOnly: true })
  const build = Array.isArray(parseJsoncObject(buffer.toString('utf8'))?.references)
  const args = [
    build ? '--build' : '--project',
    project,
    ...(option === 'watch' ? ['--watch'] : []),
    ...extra
  ]
  for (const folder of new Set([dirname(project), root])) {
    const local = join(folder, 'node_modules', 'typescript', 'bin', 'tsc')
    if ((await stat(local).catch(() => null))?.isFile()) {
      return { command: 'node', args: [local, ...args] }
    }
    const shim = join(
      folder,
      'node_modules',
      '.bin',
      process.platform === 'win32' ? 'tsc.cmd' : 'tsc'
    )
    if ((await stat(shim).catch(() => null))?.isFile()) {
      return { command: shim, args }
    }
  }
  return { command: 'tsc', args }
}
