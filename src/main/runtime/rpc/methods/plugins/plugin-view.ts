import { defineMethod } from '../../core'

export type PluginViewDesktopSurface = {
  open(params: unknown): Promise<unknown>
  shot(params: unknown): Promise<unknown>
  shotEditor(params: unknown): Promise<unknown>
  shotChrome(params: unknown): Promise<unknown>
  shotReplay(params: unknown): Promise<unknown>
}
import {
  PluginOpenParams,
  PluginShotChromeParams,
  PluginShotEditorParams,
  PluginShotParams,
  PluginShotReplayParams
} from '../../../../../shared/rpc-contract/plugins/plugins-params'

// Desktop only: a headless `orca serve` has no window to show or capture a plugin in.
let pluginViewForRpc: PluginViewDesktopSurface | null = null

export function setPluginViewForRpc(view: PluginViewDesktopSurface | null): void {
  pluginViewForRpc = view
}

// Async so a host that finds its view late can still answer these calls.
async function requirePluginView(): Promise<PluginViewDesktopSurface> {
  if (!pluginViewForRpc) {
    throw new Error('Showing plugin panels is only available in the Orca desktop app')
  }
  return pluginViewForRpc
}

export const PLUGIN_VIEW_METHODS = [
  defineMethod({
    // Renderer state only: the window is never shown, raised or focused.
    name: 'plugins.open',
    permission: 'host-admin',
    params: PluginOpenParams,
    handler: async (params) => (await requirePluginView()).open(params)
  }),
  defineMethod({
    name: 'plugins.shot',
    permission: 'host-admin',
    params: PluginShotParams,
    handler: async (params) => (await requirePluginView()).shot(params)
  }),
  defineMethod({
    name: 'plugins.shotEditor',
    permission: 'host-admin',
    params: PluginShotEditorParams,
    handler: async (params) => (await requirePluginView()).shotEditor(params)
  }),
  defineMethod({
    name: 'plugins.shotChrome',
    permission: 'host-admin',
    params: PluginShotChromeParams,
    handler: async (params) => (await requirePluginView()).shotChrome(params)
  }),
  defineMethod({
    // Never opens the plugin's panel or reaches its guest or worker; see plugin-view-replay-shot.
    name: 'plugins.shotReplay',
    permission: 'host-admin',
    params: PluginShotReplayParams,
    handler: async (params) => (await requirePluginView()).shotReplay(params)
  })
]
