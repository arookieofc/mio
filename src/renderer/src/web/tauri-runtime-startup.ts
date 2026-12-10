import { isTauriNativeHost } from './tauri-native-host'
import { takeTauriRuntimePairing } from './tauri-runtime-handshake'
import { parseWebPairingInput } from './pairing/web-pairing'
import type { GlobalSettings } from '../../../shared/settings/global-settings-types'
import { setLocalProxyRuntimeEnvironmentId } from '../../../shared/execution-host/local-proxy-runtime-environment'
import { readJson, writeJson, SETTINGS_STORAGE_KEY } from './preload-api/web-storage'
import {
  hasStoredUserSettings,
  runFirstRunOrcaAutoImport
} from './preload-api/preferences/web-orca-import-api'
import {
  createStoredWebRuntimeEnvironment,
  readStoredWebRuntimeEnvironment,
  saveStoredWebRuntimeEnvironment
} from './pairing/web-runtime-environment'
import {
  closeActiveRuntimeClients,
  manuallyDisconnectedEnvironmentIds,
  webRuntimeState
} from './runtime/client/web-runtime-session'

let nativeRuntimeEnvironmentId: string | undefined

export function getTauriRuntimeEnvironmentId(): string | undefined {
  return nativeRuntimeEnvironmentId
}

export function isTauriLocalRuntimeEnvironmentId(
  environmentId: string | null | undefined
): boolean {
  return Boolean(
    isTauriNativeHost() &&
    nativeRuntimeEnvironmentId &&
    environmentId === nativeRuntimeEnvironmentId
  )
}

export function isTauriWorkflowCommandHost(environmentId: string | undefined): boolean {
  return (
    isTauriNativeHost() &&
    (environmentId === undefined || environmentId === nativeRuntimeEnvironmentId)
  )
}

// The settings partition bootstrap persists without invoking the focus readers.
const ACTIVE_RUNTIME_ENVIRONMENT_ID_KEY = 'activeRuntimeEnvironmentId' as const

// Why standalone state: bootstrap must know the init failed after catching it,
// so WebRoot can hold the App (and its reconnecting runtime client) instead of
// silently reusing the previous launch's stale endpoint.
let tauriRuntimeInitFailure: unknown = null

export function getTauriRuntimeInitFailure(): unknown {
  return tauriRuntimeInitFailure
}

export async function initializeTauriRuntime(): Promise<void> {
  if (!isTauriNativeHost()) {
    return
  }
  try {
    const pairing = await takeTauriRuntimePairing()
    const offer = parseWebPairingInput(pairing)
    if (offer?.scope !== 'runtime') {
      throw new Error('The local runtime did not provide a runtime pairing offer.')
    }
    // Import before mounting: never reconnect to a stale port/key from the previous launch.
    const previousEnvironment = readStoredWebRuntimeEnvironment()
    const environment = createStoredWebRuntimeEnvironment({
      name: 'Mio Local',
      offer,
      previousEnvironment
    })
    closeActiveRuntimeClients()
    nativeRuntimeEnvironmentId = environment.id
    setLocalProxyRuntimeEnvironmentId(environment.id)
    manuallyDisconnectedEnvironmentIds.clear()
    webRuntimeState.activeEnvironment = environment
    saveStoredWebRuntimeEnvironment(environment)
    // Tauri owns the paired runtime, so local workspace rows must route through it rather than the
    // browser-only local/SSH transport. Preserve an explicit remote-server default if the user set one.
    const rawStoredSettings = window.localStorage.getItem(SETTINGS_STORAGE_KEY)
    const hadUserSettingsBeforeBootstrap = hasStoredUserSettings(rawStoredSettings)
    const storedSettings = readJson<Partial<GlobalSettings>>(SETTINGS_STORAGE_KEY, {})
    const existingActiveId = storedSettings[ACTIVE_RUNTIME_ENVIRONMENT_ID_KEY]?.trim() || null
    const shouldPointToLocalProxy =
      !existingActiveId || existingActiveId === previousEnvironment?.id
    writeJson(SETTINGS_STORAGE_KEY, {
      ...storedSettings,
      ...(shouldPointToLocalProxy ? { [ACTIVE_RUNTIME_ENVIRONMENT_ID_KEY]: environment.id } : {})
    })
    await runFirstRunOrcaAutoImport(hadUserSettingsBeforeBootstrap)
  } catch (error) {
    tauriRuntimeInitFailure = error
    throw error
  }
  tauriRuntimeInitFailure = null
}
