import type { CliInstallStatus } from '../../../../../shared/cli/cli-install-types'

export function isMioCliAvailableOnPath(status: CliInstallStatus | null | undefined): boolean {
  return status?.state === 'installed' && status.pathConfigured === true
}
