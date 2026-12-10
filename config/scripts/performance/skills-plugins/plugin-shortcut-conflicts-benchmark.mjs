import { runPluginCommandRegistryBenchmark } from './plugin-command-registry-benchmark.mjs'

await runPluginCommandRegistryBenchmark({
  usageFile: 'config/scripts/performance/skills-plugins/plugin-shortcut-conflicts-benchmark.mjs',
  counts: [1, 8, 32, 128],
  createPlugins(count) {
    return Array.from({ length: count }, (_, index) => ({
      pluginKey: `sample.plugin-${index}`,
      manifest: {
        contributes: {
          commands: [
            {
              id: 'open',
              title: 'Open',
              action: 'view.tasks',
              context: index % 2 ? 'worktree' : 'global'
            }
          ],
          keybindings: [{ command: 'open', key: 'Mod+Alt+T' }]
        }
      }
    }))
  },
  describeCount(count) {
    return { count }
  }
})
