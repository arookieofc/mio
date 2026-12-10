export type InstalledServiceSource<T> = T | (() => Promise<T>)

export function createInstalledServiceSlot<T extends object>(dispose?: (instance: T) => void) {
  let service: InstalledServiceSource<T> | null = null
  let loadingPromise: Promise<T | null> | null = null
  let generation = 0

  return {
    install(source: InstalledServiceSource<T> | null): void {
      generation += 1
      if (service && typeof service !== 'function') {
        dispose?.(service)
      }
      service = source
      loadingPromise = null
    },
    isInstalled(): boolean {
      return Boolean(service)
    },
    resolve(): Promise<T | null> {
      const source = service
      if (typeof source !== 'function') {
        return Promise.resolve(source)
      }
      if (!loadingPromise) {
        const loadGeneration = generation
        const loading = source()
          .then((instance) => {
            if (generation !== loadGeneration) {
              dispose?.(instance)
              return typeof service === 'function' ? null : service
            }
            service = instance
            return instance
          })
          .catch((error) => {
            if (loadingPromise === loading) {
              loadingPromise = null
            }
            throw error
          })
        loadingPromise = loading
      }
      return loadingPromise
    }
  }
}
