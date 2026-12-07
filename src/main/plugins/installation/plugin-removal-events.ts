const listeners = new Set<(pluginKey: string) => void>()

/** Told only by the uninstall path: a plugin missing from a discovery is not removed. */
export function notifyPluginRemoved(pluginKey: string): void {
  for (const listener of listeners) {
    listener(pluginKey)
  }
}
