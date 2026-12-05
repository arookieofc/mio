import type { KeybindingOverrides, KeybindingPlatform } from '../keybindings/types'
import type { PersistedUIState } from '../mio-profiles/persisted-ui-state-types'
import type { GlobalSettings } from '../settings/global-settings-types'

export type OrcaImportCategory = 'settings' | 'ui' | 'keybindings' | 'workspaces' | 'sshTargets'

export type OrcaImportSelection = Record<OrcaImportCategory, boolean>

export type OrcaImportProfileOption = {
  id: string
  label: string
  isActive: boolean
}

export type OrcaImportInspectArgs = {
  sourceDir?: string
  profileId?: string
}

export type OrcaImportClientKeybindings = {
  version: 1
  keybindings: KeybindingOverrides
  platforms: Partial<Record<KeybindingPlatform, KeybindingOverrides>>
}

export type OrcaImportAvailability = {
  settings: boolean
  ui: boolean
  keybindings: boolean
  keybindingOverrideCount: number
  workspaces: boolean
  repoCount: number
  folderWorkspaceCount: number
  projectGroupCount: number
  worktreeMetaCount: number
  sshTargets: boolean
  sshTargetCount: number
}

export type OrcaImportPreview = {
  found: boolean
  sourceDir: string
  defaultSourceDir: string
  isCustomSourceDir: boolean
  profiles: OrcaImportProfileOption[]
  selectedProfileId: string | null
  storageKind: 'sqlite' | 'json' | 'none'
  keybindingsPath: string | null
  available: OrcaImportAvailability
  currentMioProfileEmpty: boolean
  error?: string
}

export type OrcaImportApplyArgs = {
  sourceDir?: string
  profileId?: string
  categories: Partial<OrcaImportSelection>
}

export type OrcaImportAppliedCounts = {
  settingsApplied: boolean
  uiApplied: boolean
  keybindingsApplied: boolean
  keybindingOverrideCount: number
  reposImported: number
  reposSkippedExisting: number
  folderWorkspacesImported: number
  folderWorkspacesSkippedExisting: number
  projectGroupsImported: number
  worktreeMetaImported: number
  sshTargetsImported: number
  sshTargetsSkippedExisting: number
}

export type OrcaImportApplyResult = {
  ok: boolean
  sourceDir: string
  profileId: string
  applied: OrcaImportAppliedCounts
  clientSettings?: Partial<GlobalSettings>
  clientUI?: Partial<PersistedUIState>
  clientKeybindings?: OrcaImportClientKeybindings
  error?: string
}
