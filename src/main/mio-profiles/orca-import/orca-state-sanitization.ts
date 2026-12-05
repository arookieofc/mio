import type { FolderWorkspace } from '../../../shared/folder-workspaces/folder-workspace-types'
import {
  getKeybindingPlatform,
  isKeybindingActionId
} from '../../../shared/keybindings/definitions'
import { normalizeKeybindingArrayForAction } from '../../../shared/keybindings/normalization'
import type { KeybindingOverrides, KeybindingPlatform } from '../../../shared/keybindings/types'
import type { PersistedUIState } from '../../../shared/mio-profiles/persisted-ui-state-types'
import type { OrcaImportClientKeybindings } from '../../../shared/orca-import/orca-import-types'
import type { ProjectGroup } from '../../../shared/project/groups/project-group-types'
import type { Project } from '../../../shared/project/project-types'
import type { SshTarget } from '../../../shared/remote-runtime/ssh/ssh-types'
import type { Repo } from '../../../shared/repository/repo-types'
import type { GlobalSettings } from '../../../shared/settings/global-settings-types'
import type { SparsePreset } from '../../../shared/worktree/create-types'
import { stripRetiredGlobalSettings } from '../../persistence/applying-settings/terminal-settings-migrations'

const NON_TRANSFERABLE_SETTINGS_KEYS = new Set([
  'activeRuntimeEnvironmentId',
  'artifactSharingEnabled',
  'agentSkillSharingEnabled',
  'opencodeSessionCookie',
  'opencodeGoApiKey',
  'keybindings',
  'mobilePairingCustomAddress',
  'mobilePairingCustomAddresses',
  'claudeManagedAccounts',
  'activeClaudeManagedAccountId',
  'activeClaudeManagedAccountIdsByRuntime',
  'codexManagedAccounts',
  'activeCodexManagedAccountId',
  'activeCodexManagedAccountIdsByRuntime'
])

const NON_TRANSFERABLE_UI_KEYS = new Set([
  'browserKagiSessionLink',
  'featureInteractionTelemetryBuckets',
  'activeWorktreeId',
  'activeTabId',
  'activeGroupId',
  'activeTabIdByWorktree',
  'lastActiveRepoId',
  'lastActiveWorktreeId',
  'pendingRuntimeRepoRemovals'
])

const KEYBINDING_PLATFORMS: readonly KeybindingPlatform[] = ['darwin', 'linux', 'win32']
const PLAIN_PROXY_URL_RE = /^(?:https?|socks[45]?):\/\//i

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function isPlainProxyUrl(value: unknown): value is string {
  return typeof value === 'string' && PLAIN_PROXY_URL_RE.test(value.trim())
}

export function sanitizeOrcaSettingsForImport(rawSettings: unknown): Partial<GlobalSettings> {
  if (!isRecord(rawSettings)) {
    return {}
  }
  // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: `isRecord` guarantees an object; `stripRetiredGlobalSettings` destructures known optional keys safely.
  const stripped = stripRetiredGlobalSettings(rawSettings as Partial<GlobalSettings>)
  const entries = Object.entries(stripped).filter(([key, value]) => {
    if (value === undefined || NON_TRANSFERABLE_SETTINGS_KEYS.has(key)) {
      return false
    }
    if (key === 'httpProxyUrl') {
      return isPlainProxyUrl(value)
    }
    return true
  })
  // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: entries originate from Orca persisted `GlobalSettings` after excluding secrets and non-transferable keys.
  return Object.fromEntries(entries) as Partial<GlobalSettings>
}

export function sanitizeOrcaUIForImport(rawUI: unknown): Partial<PersistedUIState> {
  if (!isRecord(rawUI)) {
    return {}
  }
  const entries = Object.entries(rawUI).filter(
    ([key, value]) => value !== undefined && !NON_TRANSFERABLE_UI_KEYS.has(key)
  )
  // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: entries originate from Orca persisted `PersistedUIState` after excluding non-transferable session keys.
  return Object.fromEntries(entries) as Partial<PersistedUIState>
}

export function extractLegacyKeybindings(rawState: Record<string, unknown> | null): unknown {
  return rawState && isRecord(rawState.settings) ? rawState.settings.keybindings : undefined
}

function normalizeOverrideSection(rawSection: unknown): KeybindingOverrides {
  if (!isRecord(rawSection)) {
    return {}
  }
  const overrides: KeybindingOverrides = {}
  for (const [actionId, rawValue] of Object.entries(rawSection)) {
    if (!isKeybindingActionId(actionId)) {
      continue
    }
    let candidateList: string[] | null = null
    if (rawValue === null || rawValue === false) {
      candidateList = []
    } else if (typeof rawValue === 'string') {
      candidateList = [rawValue]
    } else if (Array.isArray(rawValue) && rawValue.every((item) => typeof item === 'string')) {
      candidateList = rawValue
    }
    if (candidateList === null) {
      continue
    }
    const normalized = normalizeKeybindingArrayForAction(actionId, candidateList)
    if (Array.isArray(normalized)) {
      overrides[actionId] = normalized
    }
  }
  return overrides
}

export function countKeybindingOverrides(doc: OrcaImportClientKeybindings): number {
  const uniqueIds = new Set<string>(Object.keys(doc.keybindings))
  for (const platform of KEYBINDING_PLATFORMS) {
    const overrides = doc.platforms[platform]
    if (!overrides) {
      continue
    }
    for (const actionId of Object.keys(overrides)) {
      uniqueIds.add(actionId)
    }
  }
  return uniqueIds.size
}

export function parseOrcaKeybindingsForImport(
  rawText: string | null,
  legacySettingsKeybindings: unknown,
  platform: NodeJS.Platform
): { document: OrcaImportClientKeybindings; overrideCount: number } {
  const emptyDoc: OrcaImportClientKeybindings = {
    version: 1,
    keybindings: {},
    platforms: { darwin: {}, linux: {}, win32: {} }
  }
  if (rawText !== null) {
    try {
      const parsed: unknown = JSON.parse(rawText)
      if (isRecord(parsed)) {
        const common =
          parsed.keybindings === undefined
            ? normalizeOverrideSection(parsed)
            : normalizeOverrideSection(parsed.keybindings)
        const rawPlatforms = isRecord(parsed.platforms) ? parsed.platforms : {}
        const platforms: Partial<Record<KeybindingPlatform, KeybindingOverrides>> = {
          darwin: normalizeOverrideSection(rawPlatforms.darwin),
          linux: normalizeOverrideSection(rawPlatforms.linux),
          win32: normalizeOverrideSection(rawPlatforms.win32)
        }
        const document: OrcaImportClientKeybindings = {
          version: 1,
          keybindings: common,
          platforms
        }
        const overrideCount = countKeybindingOverrides(document)
        if (overrideCount > 0) {
          return { document, overrideCount }
        }
      }
    } catch {
      // Ignore invalid keybindings file JSON; fall back to legacy settings keybindings if present.
    }
  }

  const legacyOverrides = normalizeOverrideSection(legacySettingsKeybindings)
  const targetPlatform = getKeybindingPlatform(platform)
  const document: OrcaImportClientKeybindings = {
    ...emptyDoc,
    platforms: {
      ...emptyDoc.platforms,
      [targetPlatform]: legacyOverrides
    }
  }
  return {
    document,
    overrideCount: countKeybindingOverrides(document)
  }
}

export type OrcaWorkspaceCatalog = {
  repos: Repo[]
  projects: Project[]
  projectGroups: ProjectGroup[]
  folderWorkspaces: FolderWorkspace[]
  worktreeMeta: Record<string, Record<string, unknown>>
  sparsePresetsByRepo: Record<string, SparsePreset[]>
  sshTargets: SshTarget[]
  deletedSshConfigAliases: string[]
}

function isRepoEntry(value: unknown): value is Repo {
  return (
    isRecord(value) &&
    typeof value.id === 'string' &&
    value.id.length > 0 &&
    typeof value.path === 'string' &&
    value.path.length > 0 &&
    typeof value.displayName === 'string'
  )
}

function isProjectEntry(value: unknown): value is Project {
  return (
    isRecord(value) &&
    typeof value.id === 'string' &&
    value.id.length > 0 &&
    Array.isArray(value.sourceRepoIds)
  )
}

function isProjectGroupEntry(value: unknown): value is ProjectGroup {
  return (
    isRecord(value) &&
    typeof value.id === 'string' &&
    value.id.length > 0 &&
    typeof value.name === 'string' &&
    value.name.trim().length > 0
  )
}

function isFolderWorkspaceEntry(value: unknown): value is FolderWorkspace {
  return (
    isRecord(value) &&
    typeof value.id === 'string' &&
    value.id.length > 0 &&
    typeof value.projectGroupId === 'string' &&
    typeof value.folderPath === 'string' &&
    value.folderPath.trim().length > 0
  )
}

function isSshTargetEntry(value: unknown): value is SshTarget {
  return (
    isRecord(value) &&
    typeof value.id === 'string' &&
    value.id.length > 0 &&
    typeof value.host === 'string' &&
    value.host.trim().length > 0 &&
    typeof value.username === 'string' &&
    typeof value.port === 'number' &&
    Number.isFinite(value.port)
  )
}

function isSparsePresetEntry(value: unknown): value is SparsePreset {
  return (
    isRecord(value) &&
    typeof value.id === 'string' &&
    typeof value.repoId === 'string' &&
    typeof value.name === 'string' &&
    Array.isArray(value.directories) &&
    value.directories.every((dir) => typeof dir === 'string')
  )
}

export function extractOrcaWorkspaceCatalog(
  rawState: Record<string, unknown> | null
): OrcaWorkspaceCatalog {
  if (!rawState) {
    return {
      repos: [],
      projects: [],
      projectGroups: [],
      folderWorkspaces: [],
      worktreeMeta: {},
      sparsePresetsByRepo: {},
      sshTargets: [],
      deletedSshConfigAliases: []
    }
  }

  const repos = Array.isArray(rawState.repos) ? rawState.repos.filter(isRepoEntry) : []
  const projects = Array.isArray(rawState.projects) ? rawState.projects.filter(isProjectEntry) : []
  const projectGroups = Array.isArray(rawState.projectGroups)
    ? rawState.projectGroups.filter(isProjectGroupEntry)
    : []
  const folderWorkspaces = Array.isArray(rawState.folderWorkspaces)
    ? rawState.folderWorkspaces.filter(isFolderWorkspaceEntry)
    : []
  const sshTargets = Array.isArray(rawState.sshTargets)
    ? rawState.sshTargets.filter(isSshTargetEntry)
    : []
  const deletedSshConfigAliases = Array.isArray(rawState.deletedSshConfigAliases)
    ? rawState.deletedSshConfigAliases.filter((alias): alias is string => typeof alias === 'string')
    : []

  const worktreeMeta: Record<string, Record<string, unknown>> = {}
  if (isRecord(rawState.worktreeMeta)) {
    for (const [worktreeId, meta] of Object.entries(rawState.worktreeMeta)) {
      if (worktreeId.length > 0 && isRecord(meta)) {
        worktreeMeta[worktreeId] = meta
      }
    }
  }

  const sparsePresetsByRepo: Record<string, SparsePreset[]> = {}
  if (isRecord(rawState.sparsePresetsByRepo)) {
    for (const [repoId, presets] of Object.entries(rawState.sparsePresetsByRepo)) {
      if (repoId.length > 0 && Array.isArray(presets)) {
        const validPresets = presets.filter(isSparsePresetEntry)
        if (validPresets.length > 0) {
          sparsePresetsByRepo[repoId] = validPresets
        }
      }
    }
  }

  return {
    repos,
    projects,
    projectGroups,
    folderWorkspaces,
    worktreeMeta,
    sparsePresetsByRepo,
    sshTargets,
    deletedSshConfigAliases
  }
}
