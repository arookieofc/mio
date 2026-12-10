import { PLUGIN_WORKSPACE_TERMINAL_LIMIT } from '../../../shared/plugins/workers/plugin-host-api-workspace-context'
import type { PluginRuntimeDelegate } from '../workers/host-api/plugin-host-service-bindings'
import {
  pluginWorkspaceTerminal,
  projectPluginWorkspaceContext,
  type PluginWorkspaceContext,
  type PluginWorkspaceTerminal
} from '../workers/host-api/plugin-workspace-projection'

async function listWorkspaceTerminals(
  delegate: PluginRuntimeDelegate,
  worktreeId: string
): Promise<PluginWorkspaceTerminal[]> {
  const { terminals } = await delegate.listTerminals(
    `id:${worktreeId}`,
    PLUGIN_WORKSPACE_TERMINAL_LIMIT,
    { includeVisualLayouts: false }
  )
  return terminals.map(pluginWorkspaceTerminal)
}

/**
 * The `workspace.changed` payload for the context as it is now, plus the focused worktree id the
 * watcher dedupes on (kept out of the payload because it can embed a provider path).
 */
export async function readPluginWorkspaceChange(delegate: PluginRuntimeDelegate): Promise<{
  change: { context: PluginWorkspaceContext }
  worktreeId: string | null
}> {
  const context = await delegate.resolveActiveWorktreeContext().catch(() => null)
  const terminals = context
    ? await listWorkspaceTerminals(delegate, context.worktreeId).catch(() => [])
    : []
  return {
    change: { context: projectPluginWorkspaceContext(context, terminals) },
    worktreeId: context?.worktreeId ?? null
  }
}
