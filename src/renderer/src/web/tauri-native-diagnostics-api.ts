import type { DiagnosticsApi } from '../../../shared/desktop-api/api/diagnostics/telemetry-api'
import { invokeNative, isTauriNativeHost } from './tauri-native-host'

export function createTauriNativeDiagnosticsApi(): DiagnosticsApi | null {
  if (!isTauriNativeHost()) {
    return null
  }
  return {
    getStatus: () => invokeNative('mio_diagnostics_get_status'),
    collectBundle: (lookbackMinutes) =>
      invokeNative('mio_diagnostics_collect_bundle', { lookbackMinutes }),
    openBundlePreview: (bundleSubmissionId) =>
      invokeNative('mio_diagnostics_open_bundle_preview', { bundleSubmissionId }),
    discardBundlePreview: (bundleSubmissionId) =>
      invokeNative('mio_diagnostics_discard_bundle_preview', { bundleSubmissionId }),
    uploadBundle: (bundleSubmissionId) =>
      invokeNative('mio_diagnostics_upload_bundle', { bundleSubmissionId }),
    deleteBundle: (ticketId) => invokeNative('mio_diagnostics_delete_bundle', { ticketId })
  }
}
