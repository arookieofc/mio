import type { ManagedMiodPreloadApi } from '../../../../../shared/desktop-api/api/runtime/managed-miod-api'
import { isWebClientLocation } from '@/app-shell/platform/web-client-location'

/** Web fallback stubs cannot manage SSH hosts. */
export function getManagedMiodApi(): ManagedMiodPreloadApi | undefined {
  return isWebClientLocation() ? undefined : window.api.runtimeEnvironments.managedMiod
}
