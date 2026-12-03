import { asRecord } from '../../../shared/workspace-setup/setup-script-import-parsers'
import {
  expandWorkspaceValue,
  hostConfiguration,
  readWorkspaceConfiguration,
  workspaceVariables
} from './openidea-workspace-configuration'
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

export async function readWorkspaceDebugPresets(
  root: string,
  activeFile: string,
  includeTasks = false
): Promise<WorkspaceDebugPreset[]> {
  const file = await canonicalProjectPath(root, activeFile)
  const entries = (await readWorkspaceConfiguration(root, 'launch.json'))?.configurations
  if (!Array.isArray(entries)) {
    return []
  }
  const variables = workspaceVariables(root, file)
  const presets: WorkspaceDebugPreset[] = []
  for (const [index, item] of entries.entries()) {
    const record = asRecord(item)
    if (!record) {
      continue
    }
    const { preLaunchTask, postDebugTask, ...config } = hostConfiguration(record)
    const hasTasks = preLaunchTask != null || postDebugTask != null
    if (
      hasTasks &&
      (!includeTasks ||
        (preLaunchTask != null && (typeof preLaunchTask !== 'string' || !preLaunchTask.trim())) ||
        (postDebugTask != null && (typeof postDebugTask !== 'string' || !postDebugTask.trim())))
    ) {
      continue
    }
    let resolved: Record<string, unknown>
    try {
      resolved = Object.fromEntries(
        Object.entries(config).map(([k, v]) => [k, expandWorkspaceValue(v, variables)])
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
      ...(hasTasks
        ? {
            workspaceTasks: {
              activeFile: file,
              before: typeof preLaunchTask === 'string' ? preLaunchTask : undefined,
              after: typeof postDebugTask === 'string' ? postDebugTask : undefined
            }
          }
        : {}),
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
