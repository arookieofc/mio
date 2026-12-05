import type { MobileApi } from '../../../shared/desktop-api/api/mobile/mobile-api'
import { invokeNative, isTauriNativeHost, listenNative } from './tauri-native-host'

type PairingActionArgs =
  | Parameters<MobileApi['getPairingQR']>[0]
  | Parameters<MobileApi['revokeDevice']>[0]
  | Parameters<MobileApi['getWindowsFirewallStatus']>[0]

export function createTauriNativeMobileApi(): Partial<MobileApi> {
  if (!isTauriNativeHost()) {
    return {}
  }
  const call = <T>(action: string, args?: PairingActionArgs): Promise<T> =>
    invokeNative<T>('mio_mobile_pairing', { request: { ...args, action } })
  return {
    listNetworkInterfaces: () => call('interfaces'),
    getPairingQR: (args) => call('pair', args),
    listDevices: () => call('devices'),
    revokeDevice: (args) => call('revoke', args),
    isWebSocketReady: () => call('status'),
    onDevicesChanged: (callback) => listenNative('mio:mobile-devices-changed', callback),
    getWindowsFirewallStatus: (args) => call('firewall-status', args),
    repairWindowsFirewall: () => call('firewall-repair'),
    openWindowsNetworkSettings: () => call('open-network-settings')
  }
}
