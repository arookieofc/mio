import type {
  PluginThemeBackground,
  PluginThemeBackgroundArtifact
} from '../../../shared/plugins/artifacts/plugin-theme-background'
import { pluginInstalledImageUrl } from '../../../shared/plugins/images/plugin-image-url'
import type { ValidDiscoveredPlugin } from '../discovery/plugin-discovery'

/** The renderer-facing image and video. Bytes are checked when served, not here: registering every
 *  theme of every plugin would otherwise read megabytes per theme that nobody may select. */
export function resolvePluginThemeBackground(
  plugin: ValidDiscoveredPlugin,
  themeIndex: number,
  background: PluginThemeBackgroundArtifact | undefined
): PluginThemeBackground | undefined {
  const contentHash = plugin.isDev ? 'dev' : plugin.contentHash
  if (!background || !contentHash || themeIndex < 0) {
    return undefined
  }
  const url = (slot: string) => pluginInstalledImageUrl(plugin.pluginKey, contentHash, slot)
  return {
    url: url(`theme-${themeIndex}`),
    ...(background.videoPath ? { videoUrl: url(`theme-${themeIndex}-video`) } : {}),
    opacity: background.opacity,
    size: background.size,
    position: background.position
  }
}
