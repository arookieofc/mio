import { vi } from 'vitest'

type RuntimeEnvironmentsBridge = Window['api']['runtimeEnvironments']

/** The preload methods a test drives; anything left out is absent, as on an older preload. */
export type RuntimeEnvironmentBridgeStub = { [Method in keyof RuntimeEnvironmentsBridge]?: unknown }

/** Replaces `window` with one that exposes only the given runtime-environment bridge methods. */
export function stubRuntimeEnvironmentBridge(bridge: RuntimeEnvironmentBridgeStub): void {
  vi.stubGlobal('window', { api: { runtimeEnvironments: bridge } })
}
