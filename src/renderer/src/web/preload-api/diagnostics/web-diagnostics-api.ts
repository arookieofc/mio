import type { PreloadApi } from '../../../../../shared/desktop-api/api-types'
import type {
  DiagnosticsBundlePayload,
  DiagnosticsStatusPayload,
  DiagnosticsUploadPayload
} from '../../../../../shared/desktop-api/api/diagnostics/telemetry-api'
import { translate } from '@/i18n/i18n'
import { invokeNative, isTauriNativeHost } from '../../tauri-native-host'
import { createTauriNativeCrashReportsApi } from '../../tauri-native-crash-reports-api'

export function createWebDiagnosticsApi(): Partial<PreloadApi> {
  const nativeCrashReports = createTauriNativeCrashReportsApi()
  return {
    crashReports: nativeCrashReports ?? {
      getLatestPending: () => Promise.resolve(null),
      getLatestReport: () => Promise.resolve(null),
      dismiss: () => Promise.resolve(null),
      recordRendererError: () => Promise.resolve({ ok: true, report: null, deduped: true }),
      recordBreadcrumb: () => {},
      submit: () =>
        Promise.resolve({
          ok: false,
          status: null,
          error: translate('auto.web.web.preload.api.fb290366b2', 'Unavailable on web.')
        }),
      copyLatestDiagnostics: () =>
        Promise.resolve({
          ok: false,
          error: translate('auto.web.web.preload.api.fb290366b2', 'Unavailable on web.')
        }),
      // Why: no Electron process on web; the caller falls back to performance.memory.
      readHeapStatistics: () => null
    },
    diagnostics: isTauriNativeHost()
      ? {
          getStatus: () => invokeNative<DiagnosticsStatusPayload>('mio_diagnostics_get_status'),
          collectBundle: (lookbackMinutes?: number) =>
            invokeNative<DiagnosticsBundlePayload>('mio_diagnostics_collect_bundle', {
              lookbackMinutes
            }),
          openBundlePreview: (bundleSubmissionId: string) =>
            invokeNative<void>('mio_diagnostics_open_bundle_preview', { bundleSubmissionId }),
          discardBundlePreview: (bundleSubmissionId: string) =>
            invokeNative<void>('mio_diagnostics_discard_bundle_preview', { bundleSubmissionId }),
          uploadBundle: (bundleSubmissionId: string) =>
            invokeNative<DiagnosticsUploadPayload>('mio_diagnostics_upload_bundle', {
              bundleSubmissionId
            }),
          deleteBundle: (ticketId: string) =>
            invokeNative<void>('mio_diagnostics_delete_bundle', { ticketId })
        }
      : {
          getStatus: () =>
            Promise.resolve({
              localFileEnabled: false,
              bundleEnabled: false,
              traceFilePath: '',
              traceFamilySize: 0
            }),
          collectBundle: () => Promise.reject(new Error('Review files are unavailable on web.')),
          openBundlePreview: () =>
            Promise.reject(new Error('Review files are unavailable on web.')),
          discardBundlePreview: () => Promise.resolve(),
          uploadBundle: () =>
            Promise.reject(new Error('Sending diagnostics is unavailable on web.')),
          deleteBundle: () => Promise.reject(new Error('Sent diagnostics are unavailable on web.'))
        }
  }
}
