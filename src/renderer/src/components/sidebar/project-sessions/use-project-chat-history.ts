import { useEffect, useMemo, useState } from 'react'
import { shallow } from 'zustand/shallow'
import { isPairedWebClientWindow } from '@/app-shell/chrome/desktop-window-chrome'
import { callRuntimeRpc } from '@/runtime/rpc/calls/runtime-rpc-call'
import { useAppStoreWithHostStatuses } from '@/store/slices/runtime-status/views/use-runtime-status-view'
import { isAgentSessionId } from '../../../../../shared/agent-session/lifecycle/agent-session-record'
import { isStructuredAgentId } from '../../../../../shared/agent-session/lifecycle/provider-handles/agent-session-provider-handle-encoding'
import {
  PROJECT_CHAT_HISTORY_RUNTIME_CAPABILITY,
  type ProjectChatHistoryEntry
} from '../../../../../shared/agent-session/view/project-chat-history'
import {
  LOCAL_EXECUTION_HOST_ID,
  parseExecutionHostId,
  toRuntimeExecutionHostId,
  type ExecutionHostId
} from '../../../../../shared/execution-host/execution-host'
import { isLocalProxyRuntimeEnvironmentId } from '../../../../../shared/execution-host/local-proxy-runtime-environment'
import {
  isRuntimeHostContactRevoked,
  lastVerifiedRuntimeStatus
} from '../../../../../shared/remote-runtime/host-status/runtime-host-status'
import { isRecord } from '../../../../../shared/validation/is-record'
import type { RuntimeClientTarget } from '../../../../../shared/remote-runtime/host-catalog/runtime-client-target'

export type HostedProjectChatHistoryEntry = ProjectChatHistoryEntry & { hostId: ExecutionHostId }

type History = {
  revision: string
  entries: HostedProjectChatHistoryEntry[]
}

function isHistoryEntry(value: unknown): value is ProjectChatHistoryEntry {
  return (
    isRecord(value) &&
    isAgentSessionId(value.sessionId) &&
    typeof value.workspaceId === 'string' &&
    isStructuredAgentId(value.agent) &&
    (typeof value.title === 'string' || value.title === null) &&
    typeof value.createdAt === 'number' &&
    Number.isFinite(value.createdAt) &&
    typeof value.lastActivityAt === 'number' &&
    Number.isFinite(value.lastActivityAt)
  )
}

function validHistoryEntry(value: unknown): value is ProjectChatHistoryEntry {
  if (!isHistoryEntry(value)) {
    return false
  }
  return !('parentPaneKey' in value) || typeof value.parentPaneKey === 'string'
}

export function useProjectChatHistory(
  enabled: boolean,
  chatTabs: readonly { id: string; entityId: string }[]
): HostedProjectChatHistoryEntry[] {
  const tabInventory = useMemo(
    () => (enabled ? JSON.stringify(chatTabs.map(({ id, entityId }) => [id, entityId])) : ''),
    [enabled, chatTabs]
  )
  const hosts = useAppStoreWithHostStatuses((state, statuses) => {
    const entries = new Map<ExecutionHostId, string>()
    if (!enabled) {
      return entries
    }
    if (!isPairedWebClientWindow()) {
      entries.set(LOCAL_EXECUTION_HOST_ID, 'local')
    }
    for (const environment of state.runtimeEnvironments) {
      const status = statuses.get(environment.id)
      if (
        !isLocalProxyRuntimeEnvironmentId(environment.id) &&
        !isRuntimeHostContactRevoked(status) &&
        lastVerifiedRuntimeStatus(status)?.capabilities?.includes(
          PROJECT_CHAT_HISTORY_RUNTIME_CAPABILITY
        )
      ) {
        entries.set(
          toRuntimeExecutionHostId(environment.id),
          `${status?.connectionGeneration ?? 0}:${status?.hostContactEpoch ?? 0}`
        )
      }
    }
    return entries
  }, shallow)
  const [history, setHistory] = useState<ReadonlyMap<ExecutionHostId, History>>(() => new Map())

  useEffect(() => {
    const abort = new AbortController()
    for (const [hostId, revision] of hosts) {
      const host = parseExecutionHostId(hostId)
      const target: RuntimeClientTarget =
        host?.kind === 'runtime'
          ? { kind: 'environment', environmentId: host.environmentId }
          : { kind: 'local' }
      void callRuntimeRpc<unknown>(target, 'agentSession.projectChatHistory', undefined, {
        signal: abort.signal,
        background: true
      }).then(
        (result) => {
          if (!abort.signal.aborted && Array.isArray(result)) {
            const entries = result.filter(validHistoryEntry).map((entry) => ({ ...entry, hostId }))
            setHistory((previous) => new Map(previous).set(hostId, { revision, entries }))
          }
        },
        () => {
          // The next tab inventory change or host reconnect refreshes the list.
        }
      )
    }
    return () => abort.abort()
  }, [hosts, tabInventory])

  return useMemo(() => {
    const entries: HostedProjectChatHistoryEntry[] = []
    for (const [hostId, revision] of hosts) {
      const page = history.get(hostId)
      if (page?.revision === revision) {
        entries.push(...page.entries)
      }
    }
    return entries
  }, [history, hosts])
}
