/** Restrict every forwarded browser selector to the host-approved workspace; never widen into desktop worktrees. */
import { AsyncLocalStorage } from 'node:async_hooks'
import { BrowserError } from '../../browser/browser-error'
import { DESKTOP_BROWSER_BRIDGE_SCOPE_CODE } from '../../../shared/browser/client-hosting/desktop-browser-bridge-protocol'

/** The SSH host a bridged command came from, so its tabs can say who is driving them. */
export type RemoteCliBrowserController = { targetId: string; hostLabel: string }

type RemoteCliBrowserScope = {
  workspaceId: string
  controller?: RemoteCliBrowserController
  revoked?: AbortSignal
  /** Attachment lifetime, independent of individual command cancel/deadline. */
  hostRevoked?: AbortSignal
  admitGuest?: (webContentsId: number) => boolean
}

const scope = new AsyncLocalStorage<RemoteCliBrowserScope>()

/** The workspace an SSH host's command is scoped to, if this call came through the bridge. */
export function remoteCliBrowserScopeWorkspaceId(): string | undefined {
  return scope.getStore()?.workspaceId
}

export function resolveRemoteCliBrowserScopeSelector(
  selector: string
): Promise<{ id: string }> | null {
  const active = scope.getStore()
  if (!active) {
    return null
  }
  if (selector === `id:${active.workspaceId}`) {
    return Promise.resolve({ id: active.workspaceId })
  }
  return Promise.reject(
    new BrowserError(
      DESKTOP_BROWSER_BRIDGE_SCOPE_CODE,
      'An SSH host can only reach browser tabs in its own workspaces.'
    )
  )
}
