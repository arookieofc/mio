import type { PreloadApi } from '../../../../shared/desktop-api/api-types'
import type { ExecutionHostId } from '../../../../shared/execution-host/execution-host'
import type { FolderWorkspaceCreateResult } from '../../../../shared/folder-workspaces/folder-workspace-create'
import type { FolderWorkspace } from '../../../../shared/folder-workspaces/folder-workspace-types'
import type {
  FolderWorkspacePathStatus,
  FolderWorkspacePathStatusRequest
} from '../../../../shared/folder-workspaces/folder-workspace-path-status'
import { callRuntimeResult, callRuntimeResultWithOwner } from '../runtime/client/web-runtime-calls'

function withRuntimeFolderWorkspaceOwner(
  workspace: FolderWorkspace,
  hostId: ExecutionHostId
): FolderWorkspace {
  return { ...workspace, executionHostId: hostId }
}

/**
 * Folder workspaces are owned by the local miod runtime in Tauri, just as they
 * are owned by the paired runtime in the browser client.
 */
export function createWebFolderWorkspacesApi(): NonNullable<
  Partial<PreloadApi>['folderWorkspaces']
> {
  return {
    list: async () => {
      // Why destructure: the field belongs to the runtime RPC envelope, not the
      // store record, so it reads through the envelope instead of the catalog selectors.
      const {
        result: { folderWorkspaces },
        hostId
      } = await callRuntimeResultWithOwner<{
        folderWorkspaces: FolderWorkspace[]
      }>('folderWorkspace.list')
      return folderWorkspaces.map((workspace) => withRuntimeFolderWorkspaceOwner(workspace, hostId))
    },
    getPathStatus: async (args: FolderWorkspacePathStatusRequest) =>
      (
        await callRuntimeResult<{ status: FolderWorkspacePathStatus }>(
          'folderWorkspace.getPathStatus',
          args
        )
      ).status,
    create: async (args) => {
      const owned = await callRuntimeResultWithOwner<FolderWorkspaceCreateResult>(
        'folderWorkspace.create',
        args
      )
      return {
        ...owned.result,
        folderWorkspace: withRuntimeFolderWorkspaceOwner(owned.result.folderWorkspace, owned.hostId)
      }
    },
    update: async (args) => {
      const owned = await callRuntimeResultWithOwner<{
        folderWorkspace: FolderWorkspace | null
      }>('folderWorkspace.update', args)
      return owned.result.folderWorkspace
        ? withRuntimeFolderWorkspaceOwner(owned.result.folderWorkspace, owned.hostId)
        : null
    },
    delete: (args) => callRuntimeResult<boolean>('folderWorkspace.delete', args)
  }
}
