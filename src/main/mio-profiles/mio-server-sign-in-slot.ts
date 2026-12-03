import {
  MIO_ACCOUNT_APPROVE_IN_BROWSER_RUNTIME_CAPABILITY,
  MIO_ACCOUNT_SERVER_SIGN_IN_RUNTIME_CAPABILITY
} from '../../shared/mio-account-runtime-capabilities'
import type { MioServerSignIn } from './mio-server-sign-in'

export type MioServerSignInSource = MioServerSignIn | (() => Promise<MioServerSignIn>)

let installedSource: MioServerSignInSource | null = null
let resolvedInstance: MioServerSignIn | null = null
let loadingPromise: Promise<MioServerSignIn | null> | null = null
let generation = 0

/** One account per host process; the runtime advertises the capability only once installed. */
export function installMioServerSignIn(server: MioServerSignInSource | null): void {
  generation += 1
  resolvedInstance?.dispose()
  resolvedInstance = typeof server === 'function' ? null : server
  installedSource = server
  loadingPromise = null
}

export function getMioServerSignIn(): MioServerSignIn | null {
  return resolvedInstance
}

export function resolveMioServerSignIn(): Promise<MioServerSignIn | null> {
  if (resolvedInstance) {
    return Promise.resolve(resolvedInstance)
  }
  const source = installedSource
  if (!source) {
    return Promise.resolve(null)
  }
  if (typeof source !== 'function') {
    resolvedInstance = source
    return Promise.resolve(source)
  }
  if (!loadingPromise) {
    const loadGeneration = generation
    const loading = source()
      .then((instance) => {
        if (generation !== loadGeneration) {
          instance.dispose()
          return resolvedInstance
        }
        resolvedInstance = instance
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

/** Only a host that installed its account sign-in can be signed in by a client. */
export function mioAccountRuntimeCapabilities(): string[] {
  return installedSource
    ? [
        MIO_ACCOUNT_SERVER_SIGN_IN_RUNTIME_CAPABILITY,
        MIO_ACCOUNT_APPROVE_IN_BROWSER_RUNTIME_CAPABILITY
      ]
    : []
}
