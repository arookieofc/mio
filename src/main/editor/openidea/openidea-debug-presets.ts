import { readNodeFileWithinLimit } from '../../../shared/file-content/node-bounded-file-reader'
import { basename, dirname, extname, relative, sep } from 'node:path'
import {
  asRecord,
  parseJsoncObject
} from '../../../shared/workspace-setup/setup-script-import-parsers'
import type { WorkspaceDebugPreset } from '../../../shared/rpc-contract/editor/openidea-debug'
import { canonicalProjectPath } from './openidea-project-path'

const adapters = new Map<string, WorkspaceDebugPreset['adapter']>([
  ['debugpy', 'debugpy'],
  ['python', 'debugpy'],
  ['node', 'js-debug'],
  ['node2', 'js-debug'],
  ['pwa-node', 'js-debug'],
  ['chrome', 'js-debug'],
  ['pwa-chrome', 'js-debug'],
  ['msedge', 'js-debug'],
  ['pwa-msedge', 'js-debug'],
  ['lldb', 'codelldb'],
  ['codelldb', 'codelldb'],
  ['lldb-dap', 'lldb-dap'],
  ['go', 'delve'],
  ['coreclr', 'netcoredbg'],
  ['rdbg', 'rdbg'],
  ['ruby', 'rdbg']
])

function expand(value: unknown, variables: Map<string, string>): unknown {
  if (typeof value === 'string') {
    return value.replace(/\$\{([^}]+)\}/g, (placeholder, name: string) => {
      const replacement = variables.get(name)
      if (replacement === undefined) {
        throw new Error(`Unsupported launch variable: ${placeholder}`)
      }
      return replacement
    })
  }
  if (Array.isArray(value)) {
    return value.map((item) => expand(item, variables))
  }
  const record = asRecord(value)
  return record
    ? Object.fromEntries(Object.entries(record).map(([k, v]) => [k, expand(v, variables)]))
    : value
}

export async function readWorkspaceDebugPresets(
  root: string,
  activeFile: string
): Promise<WorkspaceDebugPreset[]> {
  const file = await canonicalProjectPath(root, activeFile)
  let text: string
  try {
    const path = await canonicalProjectPath(root, '.vscode/launch.json')
    const { buffer } = await readNodeFileWithinLimit(path, 512 * 1024, { regularFileOnly: true })
    text = buffer.toString('utf8')
  } catch (error) {
    if (error instanceof Error && 'code' in error && error.code === 'ENOENT') {
      return []
    }
    throw error
  }
  const entries = parseJsoncObject(text)?.configurations
  if (!Array.isArray(entries)) {
    return []
  }
  const relativeFile = relative(root, file)
  const variables = new Map(
    Object.entries({
      workspaceFolder: root,
      workspaceRoot: root,
      workspaceFolderBasename: basename(root),
      file,
      fileDirname: dirname(file),
      fileBasename: basename(file),
      fileBasenameNoExtension: basename(file, extname(file)),
      fileExtname: extname(file),
      relativeFile,
      relativeFileDirname: dirname(relativeFile),
      pathSeparator: sep,
      '/': sep
    })
  )
  const platform =
    process.platform === 'win32' ? 'windows' : process.platform === 'darwin' ? 'osx' : 'linux'
  const presets: WorkspaceDebugPreset[] = []
  for (const [index, item] of entries.entries()) {
    const record = asRecord(item)
    if (!record) {
      continue
    }
    const { windows, linux, osx, ...base } = record
    const override = asRecord({ windows, linux, osx }[platform])
    const config = { ...base, ...override }
    if (override?.env) {
      config.env = { ...asRecord(base.env), ...asRecord(override.env) }
    }
    if (config.preLaunchTask || config.postDebugTask) {
      continue
    }
    let resolved: Record<string, unknown>
    try {
      resolved = Object.fromEntries(
        Object.entries(config).map(([k, v]) => [k, expand(v, variables)])
      )
    } catch {
      continue
    }
    const {
      name,
      type,
      request,
      program,
      args,
      cwd,
      env,
      presentation: _presentation,
      ...extra
    } = resolved
    const adapter = typeof type === 'string' ? adapters.get(type) : undefined
    if (!adapter || typeof type !== 'string' || (request !== 'launch' && request !== 'attach')) {
      continue
    }
    if (
      args !== undefined &&
      (!Array.isArray(args) || !args.every((arg) => typeof arg === 'string'))
    ) {
      continue
    }
    if (adapter === 'js-debug') {
      extra.type = type === 'node2' ? 'pwa-node' : type.startsWith('pwa-') ? type : `pwa-${type}`
    }
    const label = typeof name === 'string' && name.trim() ? name : type
    presets.push({
      id: `launch-json:${index}:${label}`,
      name: label,
      source: 'launch.json',
      adapter,
      request,
      program: typeof program === 'string' && program ? program : undefined,
      args: Array.isArray(args) ? args : [],
      cwd: typeof cwd === 'string' && cwd ? cwd : root,
      env: Object.fromEntries(
        Object.entries(asRecord(env) ?? {}).flatMap(([key, value]) =>
          typeof value === 'string' || typeof value === 'boolean' || typeof value === 'number'
            ? [[key, String(value)]]
            : []
        )
      ),
      extraJson: Object.keys(extra).length ? JSON.stringify(extra) : undefined
    })
  }
  return presets
}
