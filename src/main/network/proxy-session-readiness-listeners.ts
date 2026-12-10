import type { ProxySession } from './electron-default-proxy-session'

const readinessListeners = new Set<(proxySession: ProxySession) => void>()

export function notifyProxySessionReadinessChanged(proxySession: ProxySession): void {
  for (const listener of readinessListeners) {
    listener(proxySession)
  }
}
