import type { PluginManifest } from '../../../../shared/plugins/manifest/plugin-manifest'

/** A plugin whose worker runs for as long as the plugin is enabled: hooks must answer at once,
 *  and status bar items are kept current by a worker no event ever wakes. */
export function pluginNeedsResidentWorker(manifest: PluginManifest): boolean {
  return (
    manifest.main !== undefined &&
    (manifest.contributes.hooks.length > 0 || manifest.contributes.statusBarItems.length > 0)
  )
}
