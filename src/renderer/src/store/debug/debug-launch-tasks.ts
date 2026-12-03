import { invokeNative } from '@/web/tauri-native-host'
import type { OpenIdeaRunResult } from '../../../../shared/rpc-contract/editor/openidea-run'
import { callRuntimeRpc } from '@/runtime/rpc/calls/runtime-rpc-call'
import { toRuntimeWorktreeSelector } from '@/runtime/rpc/targets/runtime-worktree-selector'
import { currentDebugConnection } from './debug-runtime-connection'
import type { DebugLaunchConfig } from './debug-session-types'

async function prepareDebugLaunchTasks(
  config: DebugLaunchConfig,
  connection: ReturnType<typeof currentDebugConnection>,
  log: (text: string) => void
) {
  const hooks = config.workspaceTasks
  if (!hooks) {
    return
  }
  if (!connection) {
    throw new Error('Workspace debug tasks require an OpenIDEA execution host')
  }
  const handle = await connection.call<string | null>('prepare_tasks', {
    tasks: hooks,
    watchReadiness: true
  })
  if (!handle) {
    return
  }
  log(`Running pre-launch task: ${hooks.before}\n`)
  const worktree = toRuntimeWorktreeSelector(connection.context.worktreeId ?? '')
  let consumed = 0
  let revision: string | undefined
  while (currentDebugConnection() === connection) {
    const result = await callRuntimeRpc<OpenIdeaRunResult>(
      connection.target,
      'editor.projectRun',
      { worktree, operation: { kind: 'read', handle, offset: 0, revision } },
      { expectedEnvironmentPairingRevision: connection.revision, wake: false }
    )
    if (currentDebugConnection() !== connection) {
      break
    }
    if (result.kind === 'run') {
      const { run } = result
      revision = run.revision
      const end = run.outputEnd ?? run.output.length
      const start = end - run.output.length
      const added = run.output.slice(Math.max(0, consumed - start))
      if (added) {
        log(added)
      }
      consumed = end
      if (run.debugReady) {
        return
      }
      if (['finished', 'stopped', 'error'].includes(run.state)) {
        if (run.state === 'finished' && run.exitCode === 0) {
          return
        }
        throw new Error(run.error || `Pre-launch task ${run.state}: ${run.name}`)
      }
    } else if (result.kind !== 'unchanged') {
      throw new Error('Cannot read the pre-launch task')
    }
    await new Promise((resolve) => setTimeout(resolve, 400))
  }
  throw new Error('Debug session has ended')
}

export async function startConfiguredDebugger(
  config: DebugLaunchConfig,
  connection: ReturnType<typeof currentDebugConnection>,
  log: (text: string) => void
) {
  if (config.workspaceTasks) {
    await prepareDebugLaunchTasks(config, connection, log)
  }
  return connection
    ? connection.call<number>('start', { config })
    : invokeNative<number>('poc_debug_start', { config })
}
