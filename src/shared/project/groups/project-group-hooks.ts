import type {
  MioHooks,
  RepoHookSettings,
  SetupRunPolicy
} from '../../workspace-setup/mio-yaml-hook-types'
import type { SetupConfig } from '../../workspace-setup/hooks/mio-hook-setup-config'
export type GroupHookCheckResult = {
  status?: 'ok' | 'error'
  hasHooks: boolean
  hooks: MioHooks | null
  mayNeedUpdate: boolean
  unavailable?: 'wsl-distro-stopped' | 'wsl-distro-unverifiable'
  hookSettings?: RepoHookSettings
  setupRunPolicy: SetupRunPolicy
  setupConfig: SetupConfig | null
}
