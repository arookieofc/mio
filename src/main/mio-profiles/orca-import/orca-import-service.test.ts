import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { mkdir, mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { DEFAULT_LOCAL_MIO_PROFILE_ID } from '../../../shared/mio-profiles/mio-profiles'
import type { ProjectGroup } from '../../../shared/project/groups/project-group-types'
import type { SshTarget } from '../../../shared/remote-runtime/ssh/ssh-types'
import type { Repo } from '../../../shared/repository/repo-types'
import type { SparsePreset } from '../../../shared/worktree/create-types'
import { hostWorktreeTarget } from '../../../shared/worktree/host-qualified-identity'
import { readOrcaProfileState } from '../../foreign-sqlite-readers/readers/orca-profile-state'
import { Store } from '../../persistence/loading-store/store'
import type { ProfileStateAuthority } from '../../persistence/loading-store/profile-writing/profile-state-authority'
import { prepareProfileStateStore } from '../../persistence/profile-state/startup/profile-state-store-factory'
import SyncDatabase from '../../sqlite/sync-database'
import { applyOrcaImport, inspectOrcaImport } from './orca-import-service'
import { resolveDefaultOrcaUserDataDirs } from './orca-source-paths'

type OpenedStore = {
  store: Store
  authority: ProfileStateAuthority
}

const openedStores: OpenedStore[] = []
let tempRoot = ''

function openRealProfileStore(
  userDataPath: string,
  profileId = DEFAULT_LOCAL_MIO_PROFILE_ID
): Store {
  const profileDir = join(userDataPath, 'profiles', profileId)
  const dataFile = join(profileDir, 'mio-data.json')
  const databaseFile = join(profileDir, 'profile-state.db')
  const { initialState } = prepareProfileStateStore({
    userDataPath,
    dataFile,
    databaseFile,
    profileId,
    initializeHomeWorkspace: false
  })
  // Backup worker coverage lives in the dedicated backup-rotation tests; avoid teardown races here.
  initialState.authority.scheduleBackup = () => {}
  try {
    const store = new Store({
      dataFile,
      initializeHomeWorkspace: false,
      profileStateAuthority: initialState.authority,
      initialAuthorityState: initialState
    })
    openedStores.push({ store, authority: initialState.authority })
    return store
  } catch (error) {
    initialState.authority.close?.()
    throw error
  }
}

async function closeTrackedStore(store: Store): Promise<void> {
  const index = openedStores.findIndex((entry) => entry.store === store)
  if (index === -1) {
    return
  }
  const [entry] = openedStores.splice(index, 1)
  try {
    await entry.store.freezeWritesAsync()
  } finally {
    entry.authority.close?.()
  }
}

async function seedOrcaSqliteFixture(options: {
  orcaDir: string
  homeDir: string
  workspaceRoot: string
  profileId?: string
}): Promise<string> {
  const profileId = options.profileId ?? DEFAULT_LOCAL_MIO_PROFILE_ID
  const profileDir = join(options.orcaDir, 'profiles', profileId)
  await mkdir(profileDir, { recursive: true })
  await writeFile(
    join(options.orcaDir, 'orca-profile-index.json'),
    JSON.stringify({
      schemaVersion: 1,
      activeProfileId: profileId,
      profiles: [
        { id: profileId, name: 'Default' },
        { id: 'work-profile', name: 'Work' }
      ]
    }),
    'utf8'
  )

  const orcaStore = openRealProfileStore(options.orcaDir, profileId)
  await orcaStore.updateSettingsAndFlush({
    theme: 'dark',
    terminalFontSize: 15,
    httpProxyUrl: 'http://127.0.0.1:7890',
    activeRuntimeEnvironmentId: 'orca-env-99'
  })
  orcaStore.updateUI({
    sidebarWidth: 320,
    hideDefaultBranchWorkspace: true
  })

  const sshWork: SshTarget = {
    id: 'ssh-work',
    label: 'Work Box',
    host: 'dev.example.com',
    port: 22,
    username: 'alice',
    managedServerUnavailable: { reason: 'stale-cache', appVersion: '1.0.0' }
  }
  const ownedPlumbingSsh: SshTarget = {
    id: 'runtime-ssh-ephemeral',
    label: 'Plumbing',
    host: '127.0.0.1',
    port: 2222,
    username: 'root'
  }
  orcaStore.addSshTarget(sshWork)
  orcaStore.addSshTarget(ownedPlumbingSsh)
  orcaStore.addDeletedSshConfigAlias('old-alias')

  const parentGroup = orcaStore.createProjectGroup({
    name: 'Platform',
    parentPath: null,
    connectionId: null,
    parentGroupId: null,
    createdFrom: 'manual'
  })
  const childGroup = orcaStore.createProjectGroup({
    name: 'Services',
    parentPath: null,
    connectionId: null,
    parentGroupId: parentGroup.id,
    createdFrom: 'manual'
  })
  orcaStore.updateProjectGroup(childGroup.id, { isCollapsed: true, color: '#336699' })

  const localRepoPath = join(options.workspaceRoot, 'alpha')
  const localRepo: Repo = {
    id: 'repo-local',
    path: localRepoPath,
    displayName: 'Alpha',
    badgeColor: '#2563eb',
    addedAt: 100,
    projectGroupId: childGroup.id
  }
  const sshRepo: Repo = {
    id: 'repo-ssh',
    path: '/srv/beta',
    displayName: 'Beta',
    badgeColor: '#16a34a',
    addedAt: 200,
    connectionId: 'ssh-work',
    executionHostId: 'ssh:ssh-work',
    projectGroupId: parentGroup.id
  }
  const orphanSshRepo: Repo = {
    id: 'repo-orphan-ssh',
    path: '/srv/orphan',
    displayName: 'Orphan',
    badgeColor: '#dc2626',
    addedAt: 300,
    connectionId: 'ssh-missing',
    executionHostId: 'ssh:ssh-missing'
  }
  orcaStore.addRepo(localRepo)
  orcaStore.addRepo(sshRepo)
  orcaStore.addRepo(orphanSshRepo)

  const folderPath = join(options.workspaceRoot, 'notes')
  const createdFolder = orcaStore.createFolderWorkspace({
    projectGroupId: childGroup.id,
    name: 'Notes',
    folderPath
  })
  orcaStore.updateFolderWorkspace(createdFolder.id, {
    comment: 'Imported folder notes',
    isPinned: true,
    workspaceStatus: 'in_progress'
  })

  const mainWorktreeId = `${localRepo.id}::${localRepoPath}`
  orcaStore.setWorktreeMeta(hostWorktreeTarget({ id: mainWorktreeId, hostId: 'local' }), {
    displayName: 'Alpha Main',
    comment: 'Primary checkout',
    isPinned: true,
    workspaceStatus: 'review'
  })
  const sparsePreset: SparsePreset = {
    id: 'preset-core',
    repoId: localRepo.id,
    name: 'Core',
    directories: ['packages/core'],
    createdAt: 100,
    updatedAt: 100
  }
  orcaStore.saveSparsePreset(sparsePreset)

  await orcaStore.flushPendingOrThrowAsync()
  await closeTrackedStore(orcaStore)

  // Patch raw sqlite documents in reverse group order + inject secrets/non-transferable keys.
  const dbPath = join(profileDir, 'profile-state.db')
  const rawDb = new SyncDatabase(dbPath)
  try {
    const readDoc = (domain: string): Record<string, unknown> => {
      const row: unknown = rawDb
        .prepare('SELECT payload FROM profile_state_documents WHERE domain = ?')
        .get(domain)
      if (
        typeof row !== 'object' ||
        row === null ||
        !('payload' in row) ||
        typeof row.payload !== 'string'
      ) {
        throw new Error(`Missing domain row: ${domain}`)
      }
      const parsed: unknown = JSON.parse(row.payload)
      if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
        throw new Error(`Invalid JSON payload for domain: ${domain}`)
      }
      const out: Record<string, unknown> = {}
      return Object.assign(out, parsed)
    }
    const writeDoc = (domain: string, value: unknown): void => {
      rawDb
        .prepare('UPDATE profile_state_documents SET payload = ? WHERE domain = ?')
        .run(JSON.stringify(value), domain)
    }

    const rawSettings = readDoc('settings')
    rawSettings.httpProxyUrl = 'http://127.0.0.1:7890'
    rawSettings.opencodeSessionCookie = 'secret-cookie'
    rawSettings.opencodeGoApiKey = 'secret-go-key'
    rawSettings.claudeManagedAccounts = [{ id: 'acc-1', email: 'alice@example.com' }]
    rawSettings.codexManagedAccounts = [{ id: 'codex-1', email: 'bob@example.com' }]
    writeDoc('settings', rawSettings)

    const rawUI = readDoc('ui')
    rawUI.browserKagiSessionLink = 'https://kagi.com/session/secret'
    rawUI.activeWorktreeId = mainWorktreeId
    writeDoc('ui', rawUI)

    // Store child before parent to prove topological import ordering.
    const groups: ProjectGroup[] = [childGroup, parentGroup]
    writeDoc('projectGroups', groups)
  } finally {
    rawDb.close()
  }

  await mkdir(join(options.homeDir, '.orca'), { recursive: true })
  await writeFile(
    join(options.homeDir, '.orca', 'keybindings.json'),
    JSON.stringify({
      version: 1,
      keybindings: {
        'worktree.palette': ['Mod+Shift+P']
      },
      platforms: {
        win32: {
          'app.settings': ['Ctrl+Comma']
        }
      }
    }),
    'utf8'
  )

  return mainWorktreeId
}

describe('orca import service', () => {
  beforeEach(async () => {
    tempRoot = await mkdtemp(join(tmpdir(), 'mio-orca-import-test-'))
  })

  afterEach(async () => {
    while (openedStores.length > 0) {
      const entry = openedStores.pop()!
      await entry.store.freezeWritesAsync().catch(() => {})
      entry.authority.close?.()
    }
    if (tempRoot) {
      await rm(tempRoot, { recursive: true, force: true })
      tempRoot = ''
    }
  })

  it('resolves default Orca data directories across win32, darwin, and linux', () => {
    expect(
      resolveDefaultOrcaUserDataDirs({
        platform: 'win32',
        homeDir: 'C:\\Users\\alice',
        env: { APPDATA: 'D:\\Roaming' }
      })
    ).toEqual([join('D:\\Roaming', 'orca'), join('D:\\Roaming', 'ADE')])

    expect(
      resolveDefaultOrcaUserDataDirs({
        platform: 'win32',
        homeDir: 'C:\\Users\\alice',
        env: {}
      })
    ).toEqual([
      join('C:\\Users\\alice', 'AppData', 'Roaming', 'orca'),
      join('C:\\Users\\alice', 'AppData', 'Roaming', 'ADE')
    ])

    expect(
      resolveDefaultOrcaUserDataDirs({
        platform: 'darwin',
        homeDir: '/Users/alice',
        env: {}
      })
    ).toEqual([
      join('/Users/alice', 'Library', 'Application Support', 'Orca'),
      join('/Users/alice', 'Library', 'Application Support', 'orca')
    ])

    expect(
      resolveDefaultOrcaUserDataDirs({
        platform: 'linux',
        homeDir: '/home/alice',
        env: { XDG_CONFIG_HOME: '/home/alice/.custom-config' }
      })
    ).toEqual([
      join('/home/alice/.custom-config', 'orca'),
      join('/home/alice/.custom-config', 'ADE')
    ])

    expect(
      resolveDefaultOrcaUserDataDirs({
        platform: 'linux',
        homeDir: '/home/alice',
        env: {}
      })
    ).toEqual([join('/home/alice', '.config', 'orca'), join('/home/alice', '.config', 'ADE')])
  })

  it('rejects path-traversal profile ids, relative source folders, and self-import', async () => {
    const homeDir = join(tempRoot, 'home')
    const mioDir = join(tempRoot, 'mio-user-data')
    const orcaDir = join(tempRoot, 'orca-user-data')
    await mkdir(homeDir, { recursive: true })
    await mkdir(orcaDir, { recursive: true })
    const mioStore = openRealProfileStore(mioDir)

    const deps = {
      store: mioStore,
      currentUserDataPath: mioDir,
      homeDir,
      platform: process.platform,
      env: {},
      readSqliteState: async (dbPath: string) => readOrcaProfileState(dbPath)
    }

    for (const badId of ['../evil', 'nested/id', 'nested\\id', '..']) {
      const inspected = await inspectOrcaImport(deps, { sourceDir: orcaDir, profileId: badId })
      expect(inspected.found).toBe(false)
      expect(inspected.error).toContain('Invalid Orca profile')

      const applied = await applyOrcaImport(deps, {
        sourceDir: orcaDir,
        profileId: badId,
        categories: { settings: true }
      })
      expect(applied.ok).toBe(false)
    }

    const relativeRes = await inspectOrcaImport(deps, { sourceDir: 'relative/orca' })
    expect(relativeRes.found).toBe(false)
    expect(relativeRes.error).toBeDefined()

    const selfRes = await inspectOrcaImport(deps, { sourceDir: mioDir })
    expect(selfRes.found).toBe(false)
    expect(selfRes.error).toContain('active Mio data directory')
  })

  it('inspects, sanitizes, and imports SQLite state + keybindings idempotently into Mio Store', async () => {
    const homeDir = join(tempRoot, 'home')
    const orcaDir = join(tempRoot, 'orca-data')
    const mioDir = join(tempRoot, 'mio-data')
    const workspaceRoot = join(tempRoot, 'workspaces')
    const mainWorktreeId = await seedOrcaSqliteFixture({ orcaDir, homeDir, workspaceRoot })

    // Seed an existing Mio keybinding override to verify merge preservation.
    await mkdir(join(homeDir, '.mio'), { recursive: true })
    await writeFile(
      join(homeDir, '.mio', 'keybindings.json'),
      JSON.stringify({
        version: 1,
        keybindings: { 'app.forceReload': ['Mod+Alt+R'] },
        platforms: {}
      }),
      'utf8'
    )

    const mioStore = openRealProfileStore(mioDir)
    await mioStore.updateSettingsAndFlush({ activeRuntimeEnvironmentId: 'mio-local-env' })
    const notifyReposChanged = vi.fn()

    const deps = {
      store: mioStore,
      currentUserDataPath: mioDir,
      homeDir,
      platform: process.platform,
      env: {},
      notifyReposChanged,
      readSqliteState: async (dbPath: string) => readOrcaProfileState(dbPath)
    }

    const preview = await inspectOrcaImport(deps, { sourceDir: orcaDir })
    expect(preview.found).toBe(true)
    expect(preview.storageKind).toBe('sqlite')
    expect(preview.selectedProfileId).toBe(DEFAULT_LOCAL_MIO_PROFILE_ID)
    expect(preview.profiles).toHaveLength(2)
    expect(preview.currentMioProfileEmpty).toBe(true)
    expect(preview.available).toEqual({
      settings: true,
      ui: true,
      keybindings: true,
      keybindingOverrideCount: 2,
      workspaces: true,
      repoCount: 3,
      folderWorkspaceCount: 1,
      projectGroupCount: 2,
      worktreeMetaCount: 1,
      sshTargets: true,
      sshTargetCount: 2
    })

    const applyCategories = {
      settings: true,
      ui: true,
      keybindings: true,
      workspaces: true,
      sshTargets: true
    }
    const result = await applyOrcaImport(deps, {
      sourceDir: orcaDir,
      categories: applyCategories
    })

    expect(result.ok).toBe(true)
    expect(notifyReposChanged).toHaveBeenCalledTimes(1)
    expect(result.applied).toEqual({
      settingsApplied: true,
      uiApplied: true,
      keybindingsApplied: true,
      keybindingOverrideCount: 2,
      reposImported: 2,
      reposSkippedExisting: 1,
      folderWorkspacesImported: 1,
      folderWorkspacesSkippedExisting: 0,
      projectGroupsImported: 2,
      worktreeMetaImported: 1,
      sshTargetsImported: 1,
      sshTargetsSkippedExisting: 0
    })

    // Valid settings imported; Mio's own activeRuntimeEnvironmentId and secret stripping enforced.
    const clientSettings = result.clientSettings ?? {}
    expect(clientSettings.activeRuntimeEnvironmentId).toBeUndefined()
    expect(clientSettings.opencodeSessionCookie).toBeUndefined()
    expect(
      Object.getOwnPropertyDescriptor(clientSettings, 'opencodeGoApiKey')?.value
    ).toBeUndefined()
    expect(clientSettings.claudeManagedAccounts).toBeUndefined()
    expect(clientSettings.codexManagedAccounts).toBeUndefined()

    const importedSettings = mioStore.getSettings()
    expect(importedSettings.theme).toBe('dark')
    expect(importedSettings.terminalFontSize).toBe(15)
    expect(importedSettings.httpProxyUrl).toBe('http://127.0.0.1:7890')
    expect(importedSettings.activeRuntimeEnvironmentId).toBe('mio-local-env')
    expect(importedSettings.opencodeSessionCookie).toBe('')
    expect(
      Object.getOwnPropertyDescriptor(importedSettings, 'opencodeGoApiKey')?.value
    ).toBeUndefined()
    expect(importedSettings.claudeManagedAccounts).toEqual([])
    expect(importedSettings.codexManagedAccounts).toEqual([])

    const clientUI = result.clientUI ?? {}
    expect(clientUI.browserKagiSessionLink).toBeUndefined()
    expect(Object.getOwnPropertyDescriptor(clientUI, 'activeWorktreeId')?.value).toBeUndefined()

    const importedUI = mioStore.getUI()
    expect(importedUI.sidebarWidth).toBe(320)
    expect(importedUI.hideDefaultBranchWorkspace).toBe(true)
    expect(importedUI.browserKagiSessionLink).not.toBe('https://kagi.com/session/secret')
    expect(Object.getOwnPropertyDescriptor(importedUI, 'activeWorktreeId')?.value).not.toBe(
      mainWorktreeId
    )

    // Keybindings merged cleanly with pre-existing Mio bindings.
    const mioKeybindingsRaw: unknown = JSON.parse(
      await readFile(join(homeDir, '.mio', 'keybindings.json'), 'utf8')
    )
    expect(mioKeybindingsRaw).toMatchObject({
      keybindings: {
        'app.forceReload': ['Mod+Alt+R'],
        'worktree.palette': ['Mod+Shift+P']
      },
      platforms: {
        win32: {
          'app.settings': ['Ctrl+Comma']
        }
      }
    })

    // SSH target imported cleanly (plumbing target skipped, transient error fields stripped).
    const mioSshTargets = mioStore.getSshTargets()
    expect(mioSshTargets).toHaveLength(1)
    expect(mioSshTargets[0]).toMatchObject({ id: 'ssh-work', host: 'dev.example.com' })
    expect(mioSshTargets[0].managedServerUnavailable).toBeUndefined()
    expect(mioStore.getDeletedSshConfigAliases()).toContain('old-alias')

    // Project groups imported parent-before-child with remapped parentGroupId.
    const mioGroups = mioStore.getProjectGroups()
    expect(mioGroups).toHaveLength(2)
    const importedParent = mioGroups.find((g) => g.name === 'Platform')!
    const importedChild = mioGroups.find((g) => g.name === 'Services')!
    expect(importedParent.parentGroupId).toBeNull()
    expect(importedChild.parentGroupId).toBe(importedParent.id)
    expect(importedChild.isCollapsed).toBe(true)

    // Local & reachable SSH repos imported; orphan SSH repo skipped.
    const mioRepos = mioStore.getRepos()
    expect(mioRepos.map((r) => r.id).sort()).toEqual(['repo-local', 'repo-ssh'])
    expect(mioRepos.find((r) => r.id === 'repo-local')?.projectGroupId).toBe(importedChild.id)
    expect(mioRepos.find((r) => r.id === 'repo-ssh')?.projectGroupId).toBe(importedParent.id)

    // Folder workspace, worktree metadata, and sparse preset imported.
    const mioFolders = mioStore.getFolderWorkspaces()
    expect(mioFolders).toHaveLength(1)
    expect(mioFolders[0]).toMatchObject({
      projectGroupId: importedChild.id,
      comment: 'Imported folder notes',
      isPinned: true,
      workspaceStatus: 'in_progress'
    })
    expect(mioStore.getWorktreeMetaForHost(mainWorktreeId, 'local')).toMatchObject({
      displayName: 'Alpha Main',
      comment: 'Primary checkout',
      isPinned: true,
      workspaceStatus: 'review'
    })
    expect(mioStore.getSparsePresets('repo-local').map((p) => p.name)).toContain('Core')

    // Re-running import is idempotent and creates no duplicates.
    const secondResult = await applyOrcaImport(deps, {
      sourceDir: orcaDir,
      categories: applyCategories
    })
    expect(secondResult.ok).toBe(true)
    expect(secondResult.applied).toEqual({
      settingsApplied: true,
      uiApplied: true,
      keybindingsApplied: true,
      keybindingOverrideCount: 2,
      reposImported: 0,
      reposSkippedExisting: 3,
      folderWorkspacesImported: 0,
      folderWorkspacesSkippedExisting: 1,
      projectGroupsImported: 0,
      worktreeMetaImported: 0,
      sshTargetsImported: 0,
      sshTargetsSkippedExisting: 1
    })
    expect(mioStore.getRepos()).toHaveLength(2)
    expect(mioStore.getFolderWorkspaces()).toHaveLength(1)
    expect(mioStore.getProjectGroups()).toHaveLength(2)
    expect(mioStore.getSshTargets()).toHaveLength(1)
  })

  it('falls back to legacy orca-data.json and drops sealed proxy URLs', async () => {
    const homeDir = join(tempRoot, 'json-home')
    const orcaDir = join(tempRoot, 'legacy-orca')
    const mioDir = join(tempRoot, 'legacy-mio')
    await mkdir(homeDir, { recursive: true })
    await mkdir(orcaDir, { recursive: true })

    await writeFile(
      join(orcaDir, 'orca-data.json'),
      JSON.stringify({
        settings: {
          theme: 'light',
          httpProxyUrl: 'sealed:v1:encrypted-blob',
          activeRuntimeEnvironmentId: 'legacy-env'
        },
        repos: [
          {
            id: 'legacy-repo',
            path: join(tempRoot, 'legacy-workspace'),
            displayName: 'Legacy Repo',
            badgeColor: '#000000',
            addedAt: 50
          }
        ]
      }),
      'utf8'
    )

    const mioStore = openRealProfileStore(mioDir)
    const deps = {
      store: mioStore,
      currentUserDataPath: mioDir,
      homeDir,
      platform: process.platform,
      env: {},
      readSqliteState: async (dbPath: string) => readOrcaProfileState(dbPath)
    }

    const preview = await inspectOrcaImport(deps, { sourceDir: orcaDir })
    expect(preview.found).toBe(true)
    expect(preview.storageKind).toBe('json')
    expect(preview.available.settings).toBe(true)
    expect(preview.available.repoCount).toBe(1)

    const result = await applyOrcaImport(deps, {
      sourceDir: orcaDir,
      categories: { settings: true, workspaces: true }
    })
    expect(result.ok).toBe(true)
    expect(result.applied.settingsApplied).toBe(true)
    expect(result.applied.reposImported).toBe(1)

    const settings = mioStore.getSettings()
    expect(settings.theme).toBe('light')
    expect(result.clientSettings?.httpProxyUrl).toBeUndefined()
    expect(settings.httpProxyUrl).toBe('')
    expect(settings.activeRuntimeEnvironmentId).not.toBe('legacy-env')
    expect(mioStore.getRepos().map((r) => r.id)).toEqual(['legacy-repo'])
  })
})
