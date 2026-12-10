import type { SshConnection } from '../../connection/ssh-connection'
import { RELAY_REMOTE_DIR } from '../../../managed-server/install/remote-install-root'
import '../../../managed-server/install/remote-install-model'
import './ssh-host-relay-windows-inventory'
import './ssh-relay-endpoint-pty-count'
import { execCommand } from '../../remote-exec/remote-exec-command'
import './ssh-relay-instance-id'
import './ssh-relay-windows-launch-command'
import '../../../managed-server/install/remote-install-gc-listing-command'
import { joinRemotePath, type RemoteHostPlatform } from '../../remote-host/ssh-remote-platform'
import { isNodeRuntimeTarget } from '../../../../shared/node-runtime/node-runtime-pin'
import { miodNodeRuntimeExecutable } from '../../../../shared/remote-runtime/miod-distribution/miod-artifacts'
import {
  nodeRuntimeStoreDir,
  remoteNodeRuntimePresentCommand
} from '../../../managed-server/install/miod-remote-node-runtime'
import { REMOTE_NODE_RUNTIME_READY } from '../../../managed-server/install/miod-remote-node-runtime-report'
import { resolveRemoteNodePath } from '../../remote-host/node-toolchain/ssh-remote-node-resolution'

/** Prefer the host's published pinned relay runtime; fall back to its own Node. */
export async function windowsCensusNodePath(
  conn: SshConnection,
  host: RemoteHostPlatform,
  remoteHome: string,
  signal?: AbortSignal
): Promise<string | null> {
  const target = `${host.os}-${host.arch}`
  if (isNodeRuntimeTarget(target)) {
    const runtimeDir = nodeRuntimeStoreDir(
      host,
      joinRemotePath(host, remoteHome, RELAY_REMOTE_DIR),
      target
    )
    const present = await execCommand(conn, remoteNodeRuntimePresentCommand(host, runtimeDir), {
      wrapCommand: false,
      signal
    }).catch(() => '')
    if (present.trim() === REMOTE_NODE_RUNTIME_READY) {
      return joinRemotePath(host, runtimeDir, miodNodeRuntimeExecutable(target))
    }
  }
  return resolveRemoteNodePath(conn, host, { signal }).catch(() => null)
}
