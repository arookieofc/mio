import type { PreloadApi } from '../../../../../shared/desktop-api/api-types'
import type {
  WorkspacePortKillResult,
  WorkspacePortPageProbeResult,
  WorkspacePortScanResult
} from '../../../../../shared/workspace/ports/workspace-ports'
import { callRuntimeResult } from '../../runtime/client/web-runtime-calls'
import { requireActiveEnvironmentOrNull } from '../../runtime/client/web-runtime-session'
import { getBrowserPlatform, noopUnsubscribe } from '../web-storage'

export function createWebWorkspacePortsApi(): Partial<PreloadApi> {
  return {
    workspacePorts: {
      scan: (args) => {
        if (!requireActiveEnvironmentOrNull()) {
          return Promise.resolve({
            platform: getBrowserPlatform(),
            scannedAt: Date.now(),
            ports: [],
            unavailableReason:
              'Workspace port scanning is unavailable for browser-local workspaces.'
          })
        }
        return callRuntimeResult<WorkspacePortScanResult>(
          'workspacePorts.scan',
          args?.repoId ? { repoId: args.repoId } : {}
        )
      },
      kill: (args) => {
        if (!requireActiveEnvironmentOrNull()) {
          return Promise.resolve({
            ok: false,
            reason: 'Workspace port management is unavailable for browser-local workspaces.'
          })
        }
        return callRuntimeResult<WorkspacePortKillResult>('workspacePorts.kill', {
          ...(args.repoId ? { repoId: args.repoId } : {}),
          pid: args.pid,
          port: args.port
        })
      },
      probePage: (args) => {
        if (!requireActiveEnvironmentOrNull()) {
          return Promise.resolve({ kind: 'not-page' })
        }
        return callRuntimeResult<WorkspacePortPageProbeResult>('workspacePorts.probePage', {
          host: args.host,
          port: args.port,
          protocol: args.protocol
        })
      },
      onAdvertisedUrlChanged: () => noopUnsubscribe
    }
  }
}
