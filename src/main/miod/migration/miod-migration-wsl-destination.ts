// In-place WSL moves require the desktop-launched miod in the source distro to own the unchanged paths.
import type { MiodMigrationManifestSource } from '../../../shared/miod-migration/miod-migration-manifest'
import { isMiodMigrationLocalWslSource } from '../../../shared/miod-migration/miod-migration-source-kind'
import { isWslHostMiodProcess } from '../../wsl/filesystem/wsl-guest-windows-drive-path'
import { MIOD_WSL_DISTRO_GUID_ENV } from '../../../shared/remote-runtime/serve-supervisor/miod-server-launch-env'

export const MIOD_MIGRATION_SOURCE_NOT_THIS_HOST = 'miod_migration_source_not_this_host'

export function servesLocalWslMigrationSource(
  env: NodeJS.ProcessEnv = process.env,
  platform: NodeJS.Platform = process.platform
): boolean {
  return isWslHostMiodProcess(env, platform)
}

// E2E hosts stand in for a WSL host's miod; a real one is identified by isWslHostMiodProcess.
export const MIO_E2E_WSL_MOVE_DESTINATION_ENV = 'MIO_E2E_WSL_MOVE_DESTINATION'

/**
 * Whether this host is a WSL move's destination: it installs moved panes' terminal history and
 * serves their stored scrollback. Every other host keeps that wire surface off.
 */
export function servesWslMovedPaneHistory(env: NodeJS.ProcessEnv = process.env): boolean {
  return isWslHostMiodProcess(env) || env[MIO_E2E_WSL_MOVE_DESTINATION_ENV] === '1'
}

export function assertMiodMigrationSourceServedHere(
  source: MiodMigrationManifestSource,
  env: NodeJS.ProcessEnv = process.env,
  platform: NodeJS.Platform = process.platform
): void {
  if (!isMiodMigrationLocalWslSource(source)) {
    return
  }
  // WSL distro names and their UNC forms are case-insensitive.
  const distro = env.WSL_DISTRO_NAME?.trim().toLowerCase()
  if (!servesLocalWslMigrationSource(env, platform) || distro !== source.distro.toLowerCase()) {
    throw new Error(MIOD_MIGRATION_SOURCE_NOT_THIS_HOST)
  }
  // Re-registering a distro reuses its name, not its files; require its registry ID when supplied.
  const guid = env[MIOD_WSL_DISTRO_GUID_ENV]?.trim().toLowerCase()
  if (source.distroGuid !== undefined && guid !== source.distroGuid.toLowerCase()) {
    throw new Error(MIOD_MIGRATION_SOURCE_NOT_THIS_HOST)
  }
}
