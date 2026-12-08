import { runPluginCommandRegistryBenchmark } from './plugin-command-registry-benchmark.mjs'

await runPluginCommandRegistryBenchmark({
  usageFile: 'config/scripts/performance/skills-plugins/plugin-command-bindings-benchmark.mjs',
  counts: [1, 16, 64, 256],
  createPlugins(count) {
    return [
      {
        pluginKey: 'sample.commands',
        manifest: {
          contributes: {
            commands: Array.from({ length: count }, (_, index) => ({
              id: `command-${index}`,
              title: `Command ${index}`,
              action: 'view.tasks'
            })),
            keybindings: Array.from({ length: Math.min(count, 104) }, (_, index) => ({
              command: `command-${index}`,
              key: `Mod+${Math.floor(index / 26) & 1 ? 'Alt+' : ''}${Math.floor(index / 26) & 2 ? 'Shift+' : ''}${String.fromCharCode(65 + (index % 26))}`
            }))
          }
        }
      }
    ]
  },
  describeCount(count) {
    return { commands: count, bindings: Math.min(count, 104) }
  }
})
