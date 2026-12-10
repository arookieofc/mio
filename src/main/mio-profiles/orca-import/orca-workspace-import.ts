import {
  getRepoExecutionHostId,
  parseExecutionHostId,
  type ExecutionHostId
} from '../../../shared/execution-host/execution-host'
import { normalizeRuntimePathForComparison } from '../../../shared/file-access/cross-platform-path'
import type { FolderWorkspace } from '../../../shared/folder-workspaces/folder-workspace-types'
import type { ProjectGroup } from '../../../shared/project/groups/project-group-types'
import type { Project } from '../../../shared/project/project-types'
import type { Repo } from '../../../shared/repository/repo-types'
import type { SparsePreset } from '../../../shared/worktree/create-types'
import type { RuntimeStore } from '../../runtime/construction/runtime-store-contract'
import type { OrcaWorkspaceCatalog } from './orca-state-sanitization'
import { importOrcaWorktreeMetadata } from './orca-worktree-meta-import'

function projectGroupMatchKey(group: {
  name: string
  parentPath: string | null
  connectionId?: string | null
  parentGroupId: string | null
}): string {
  const pathKey = group.parentPath ? normalizeRuntimePathForComparison(group.parentPath) : ''
  return `${group.name.trim()}::${pathKey}::${group.connectionId ?? ''}::${group.parentGroupId ?? ''}`
}

function orderProjectGroupsTopologically(groups: readonly ProjectGroup[]): ProjectGroup[] {
  const byId = new Map(groups.map((group) => [group.id, group]))
  const visited = new Set<string>()
  const visiting = new Set<string>()
  const ordered: ProjectGroup[] = []

  const visit = (group: ProjectGroup): void => {
    if (visited.has(group.id) || visiting.has(group.id)) {
      return
    }
    visiting.add(group.id)
    if (group.parentGroupId) {
      const parent = byId.get(group.parentGroupId)
      if (parent) {
        visit(parent)
      }
    }
    visiting.delete(group.id)
    visited.add(group.id)
    ordered.push(group)
  }

  for (const group of groups) {
    visit(group)
  }
  return ordered
}

function importProjectGroups(
  store: RuntimeStore,
  sourceGroups: readonly ProjectGroup[]
): { groupIdMap: Map<string, string>; existingGroupIds: Set<string>; importedCount: number } {
  const existingGroups = store.getProjectGroups?.() ?? []
  const existingGroupIds = new Set(existingGroups.map((group) => group.id))
  const existingByKey = new Map(
    existingGroups.map((group) => [projectGroupMatchKey(group), group.id])
  )
  const groupIdMap = new Map<string, string>()
  let importedCount = 0

  for (const group of orderProjectGroupsTopologically(sourceGroups)) {
    const mappedParentId = group.parentGroupId
      ? (groupIdMap.get(group.parentGroupId) ??
        (existingGroupIds.has(group.parentGroupId) ? group.parentGroupId : null))
      : null
    const matchKey = projectGroupMatchKey({
      name: group.name,
      parentPath: group.parentPath ?? null,
      connectionId: group.connectionId ?? null,
      parentGroupId: mappedParentId
    })
    const existingId = existingByKey.get(matchKey)
    if (existingId) {
      groupIdMap.set(group.id, existingId)
      continue
    }
    const created = store.createProjectGroup?.({
      name: group.name,
      parentPath: group.parentPath ?? null,
      connectionId: group.connectionId ?? null,
      parentGroupId: mappedParentId,
      createdFrom: group.createdFrom ?? 'migration'
    })
    if (!created) {
      continue
    }
    store.updateProjectGroup?.(created.id, {
      isCollapsed: group.isCollapsed,
      color: group.color ?? null,
      ...(group.hookSettings ? { hookSettings: group.hookSettings } : {})
    })
    groupIdMap.set(group.id, created.id)
    existingGroupIds.add(created.id)
    existingByKey.set(matchKey, created.id)
    importedCount += 1
  }

  return { groupIdMap, existingGroupIds, importedCount }
}

function isHostReachable(hostId: ExecutionHostId, knownSshIds: ReadonlySet<string>): boolean {
  const parsed = parseExecutionHostId(hostId)
  if (!parsed) {
    return false
  }
  return parsed.kind !== 'ssh' || knownSshIds.has(parsed.targetId)
}

function syncProjectPreferencesAndPresets(
  store: RuntimeStore,
  sourceProjects: readonly Project[],
  sparsePresetsByRepo: Readonly<Record<string, readonly SparsePreset[]>>,
  itemIdMap: ReadonlyMap<string, string>,
  validMioItemIds: ReadonlySet<string>
): void {
  const mioProjects = store.getProjects?.() ?? []
  for (const srcProject of sourceProjects) {
    if (!srcProject.localWindowsRuntimePreference) {
      continue
    }
    const mappedSourceIds = new Set(srcProject.sourceRepoIds.map((id) => itemIdMap.get(id) ?? id))
    const targetProject = mioProjects.find(
      (project) =>
        project.id === srcProject.id ||
        project.sourceRepoIds.some((sourceId) => mappedSourceIds.has(sourceId))
    )
    if (targetProject && !targetProject.localWindowsRuntimePreference) {
      store.updateProject?.(targetProject.id, {
        localWindowsRuntimePreference: srcProject.localWindowsRuntimePreference
      })
    }
  }

  for (const [orcaItemId, presets] of Object.entries(sparsePresetsByRepo)) {
    const mioItemId = itemIdMap.get(orcaItemId) ?? orcaItemId
    if (!validMioItemIds.has(mioItemId)) {
      continue
    }
    const existing = store.getSparsePresets?.(mioItemId) ?? []
    const existingIds = new Set(existing.map((preset) => preset.id))
    const existingNames = new Set(existing.map((preset) => preset.name))
    for (const preset of presets) {
      if (existingIds.has(preset.id) || existingNames.has(preset.name)) {
        continue
      }
      store.saveSparsePreset?.({ ...preset, repoId: mioItemId })
      existingIds.add(preset.id)
      existingNames.add(preset.name)
    }
  }
}

export function importOrcaWorkspaces(
  store: RuntimeStore,
  catalog: OrcaWorkspaceCatalog
): {
  reposImported: number
  reposSkippedExisting: number
  folderWorkspacesImported: number
  folderWorkspacesSkippedExisting: number
  projectGroupsImported: number
  worktreeMetaImported: number
} {
  const knownSshIds = new Set((store.getSshTargets?.() ?? []).map((target) => target.id))
  const {
    groupIdMap,
    existingGroupIds,
    importedCount: projectGroupsImported
  } = importProjectGroups(store, catalog.projectGroups)

  const existingIdsByHost = new Map<ExecutionHostId, Set<string>>()
  const existingPathToIdByHost = new Map<ExecutionHostId, Map<string, string>>()
  const mioItemsById = new Map<string, Repo[]>()

  const registerMioItem = (item: Repo, hostId: ExecutionHostId): void => {
    const idSet = existingIdsByHost.get(hostId) ?? new Set<string>()
    idSet.add(item.id)
    existingIdsByHost.set(hostId, idSet)

    const pathMap = existingPathToIdByHost.get(hostId) ?? new Map<string, string>()
    pathMap.set(normalizeRuntimePathForComparison(item.path), item.id)
    existingPathToIdByHost.set(hostId, pathMap)

    const list = mioItemsById.get(item.id) ?? []
    list.push(item)
    mioItemsById.set(item.id, list)
  }

  for (const existingItem of store.getRepos()) {
    registerMioItem(existingItem, getRepoExecutionHostId(existingItem))
  }

  const itemIdMap = new Map<string, string>()
  let reposImported = 0
  let reposSkippedExisting = 0

  for (const candidate of catalog.repos) {
    const hostId = getRepoExecutionHostId(candidate)
    if (!isHostReachable(hostId, knownSshIds)) {
      reposSkippedExisting += 1
      continue
    }
    const pathKey = normalizeRuntimePathForComparison(candidate.path)
    const existingByPath = existingPathToIdByHost.get(hostId)?.get(pathKey)
    if (existingByPath || existingIdsByHost.get(hostId)?.has(candidate.id)) {
      itemIdMap.set(candidate.id, existingByPath ?? candidate.id)
      reposSkippedExisting += 1
      continue
    }
    const { miodRetained: _retained, ...restItem } = candidate
    void _retained
    const mappedGroupId = candidate.projectGroupId
      ? (groupIdMap.get(candidate.projectGroupId) ??
        (existingGroupIds.has(candidate.projectGroupId) ? candidate.projectGroupId : null))
      : null
    const prepared: Repo = {
      ...restItem,
      projectGroupId: mappedGroupId ?? null
    }
    store.addRepo(prepared)
    registerMioItem(prepared, hostId)
    itemIdMap.set(candidate.id, prepared.id)
    reposImported += 1
  }

  syncProjectPreferencesAndPresets(
    store,
    catalog.projects,
    catalog.sparsePresetsByRepo,
    itemIdMap,
    new Set(mioItemsById.keys())
  )

  const folderKey = (
    folder: Pick<FolderWorkspace, 'folderPath' | 'connectionId' | 'executionHostId'>
  ): string =>
    `${getRepoExecutionHostId(folder)}::${normalizeRuntimePathForComparison(folder.folderPath)}`
  const existingFolderKeys = new Set((store.getFolderWorkspaces?.() ?? []).map(folderKey))
  let folderWorkspacesImported = 0
  let folderWorkspacesSkippedExisting = 0

  for (const folder of catalog.folderWorkspaces) {
    const hostId = getRepoExecutionHostId(folder)
    const key = folderKey(folder)
    if (!isHostReachable(hostId, knownSshIds) || existingFolderKeys.has(key)) {
      folderWorkspacesSkippedExisting += 1
      continue
    }
    const mappedGroupId =
      groupIdMap.get(folder.projectGroupId) ??
      (existingGroupIds.has(folder.projectGroupId) ? folder.projectGroupId : null)
    if (!mappedGroupId) {
      folderWorkspacesSkippedExisting += 1
      continue
    }
    const created = store.createFolderWorkspace?.({
      projectGroupId: mappedGroupId,
      name: folder.name,
      folderPath: folder.folderPath,
      connectionId: folder.connectionId ?? null,
      linkedTask: folder.linkedTask,
      linkedItems: folder.linkedItems,
      linkedTaskSourceContext: folder.linkedTaskSourceContext,
      creatorProvenance: folder.creatorProvenance,
      createdWithAgent: folder.createdWithAgent
    })
    if (!created) {
      folderWorkspacesSkippedExisting += 1
      continue
    }
    store.updateFolderWorkspace?.(created.id, {
      comment: folder.comment,
      isArchived: folder.isArchived,
      isPinned: folder.isPinned,
      sortOrder: folder.sortOrder,
      ...(folder.manualOrder !== undefined ? { manualOrder: folder.manualOrder } : {}),
      ...(folder.workspaceStatus ? { workspaceStatus: folder.workspaceStatus } : {})
    })
    existingFolderKeys.add(key)
    folderWorkspacesImported += 1
  }

  const worktreeMetaImported = importOrcaWorktreeMetadata(store, catalog.worktreeMeta, mioItemsById)

  return {
    reposImported,
    reposSkippedExisting,
    folderWorkspacesImported,
    folderWorkspacesSkippedExisting,
    projectGroupsImported,
    worktreeMetaImported
  }
}
