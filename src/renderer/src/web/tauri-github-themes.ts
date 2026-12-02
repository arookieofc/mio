import manifest from '../../../../resources/plugins/launch/stablyai.orca-github-vscode-theme/orca-plugin.json'
import bundles from '../../../../resources/plugins/launch/bundled-plugins.json'
import { parsePluginAppThemeArtifact } from '../../../shared/plugins/artifacts/plugin-theme-artifact'
import { parsePluginTerminalThemeArtifact } from '../../../shared/plugins/artifacts/plugin-terminal-theme-artifact'

const files = import.meta.glob<string>(['./themes/*.json', './terminal/*.json'], {
  base: '../../../../resources/plugins/launch/stablyai.orca-github-vscode-theme',
  eager: true,
  import: 'default',
  query: '?raw'
})
const pluginKey = `${manifest.publisher}.${manifest.id}`
const revision =
  bundles.plugins.find((plugin) => plugin.pluginKey === pluginKey)?.contentHash ?? manifest.version

function registration(entry: { id: string; title: string }) {
  return {
    id: `plugin:${pluginKey}/${entry.id}` as const,
    pluginKey,
    pluginName: manifest.name,
    label: entry.title
  }
}

export const appThemes = manifest.contributes.themes.map((entry) => {
  const { base, tokens, tokenColors } = parsePluginAppThemeArtifact(files[`./${entry.path}`])
  return { ...registration(entry), base, tokens, tokenColors, revision }
})
export const terminalThemes = manifest.contributes.terminalThemes.map((entry) => ({
  ...registration(entry),
  ...parsePluginTerminalThemeArtifact(files[`./${entry.path}`])
}))
