import { useCallback, useEffect, useMemo } from 'react'
import { useTranslation } from 'react-i18next'
import { shallow } from 'zustand/shallow'
import type { GlobalSettings } from '../../../../../shared/settings/global-settings-types'
import {
  LOCAL_EXECUTION_HOST_ID,
  toRuntimeExecutionHostId,
  type ExecutionHostId
} from '../../../../../shared/execution-host/execution-host'
import { getLocalProxyRuntimeEnvironmentId } from '../../../../../shared/execution-host/local-proxy-runtime-environment'
import { getHostDisplayLabelOverrides } from '../../../../../shared/execution-host/host-setting-overrides'
import { buildExecutionHostRegistry } from '../../../../../shared/execution-host/execution-host-registry'
import type { PublicKnownRuntimeEnvironment } from '../../../../../shared/remote-runtime/host-catalog/runtime-environments'
import { useAppStoreWithHostStatuses } from '@/store/slices/runtime-status/views/use-runtime-status-view'
import type {
  RuntimeTerminalQuickCommands,
  TerminalQuickCommandHostsSlice
} from '@/store/terminals/quick-commands/terminal-quick-command-hosts'
import { getExecutionHostIdForWorktree } from '@/lib/workspace/ownership/worktree-runtime-owner'
import {
  getTranslatedExecutionHostLabel,
  translateHostDisplayLabel
} from '@/runtime/hosts/display/execution-host-label'
import { readUiLanguageMemoInput } from '@/i18n/ui-language-memo-input'
import {
  createLocalTerminalQuickCommandHost,
  createTerminalQuickCommandHost,
  getQuickCommandRuntimeEnvironmentId,
  type TerminalQuickCommandHost
} from './terminal-quick-command-host-collections'

export type {
  HostedTerminalQuickCommand,
  TerminalQuickCommandHost,
  TerminalQuickCommandMenuHost
} from './terminal-quick-command-host-collections'

type TerminalQuickCommandHostState = {
  executionHostId: ExecutionHostId
  loadRemote: TerminalQuickCommandHostsSlice['loadRuntimeTerminalQuickCommands'] | null
  localProxyState: RuntimeTerminalQuickCommands | undefined
  localProxyConnectionGeneration: number
  remoteConnectionGeneration: number
  remoteEnvironmentId: string | undefined
  remoteState: RuntimeTerminalQuickCommands | undefined
  runtimeEnvironments: readonly PublicKnownRuntimeEnvironment[]
  settings: GlobalSettings | null
}

const EMPTY_RUNTIME_ENVIRONMENTS: readonly PublicKnownRuntimeEnvironment[] = []
const DISABLED_TERMINAL_QUICK_COMMAND_HOSTS: TerminalQuickCommandHost[] = []
const DISABLED_TERMINAL_QUICK_COMMAND_HOST_STATE: TerminalQuickCommandHostState = {
  executionHostId: LOCAL_EXECUTION_HOST_ID,
  loadRemote: null,
  localProxyState: undefined,
  localProxyConnectionGeneration: 0,
  remoteConnectionGeneration: 0,
  remoteEnvironmentId: undefined,
  remoteState: undefined,
  runtimeEnvironments: EMPTY_RUNTIME_ENVIRONMENTS,
  settings: null
}

export function shouldShowTerminalQuickCommandHostOwnership(hosts: readonly unknown[]): boolean {
  return hosts.length > 1
}

export function getTerminalQuickCommandHostOptions(
  settings: GlobalSettings | null | undefined,
  runtimeEnvironments: readonly Pick<PublicKnownRuntimeEnvironment, 'id' | 'name'>[]
): { id: ExecutionHostId; label: string; isDefaultLocalLabel?: boolean }[] {
  return buildExecutionHostRegistry({
    repos: [],
    settings,
    hostSource: 'configured-only',
    runtimeEnvironments,
    hostLabelOverrides: getHostDisplayLabelOverrides(settings)
  })
    .filter((host) => host.mergedIntoHostId !== LOCAL_EXECUTION_HOST_ID)
    .map((host) => ({
      id: host.id,
      label: host.label,
      isDefaultLocalLabel: host.isDefaultLocalLabel
    }))
}

export function useTerminalQuickCommandHosts(
  worktreeId: string,
  enabled = true
): {
  executionHostId: ExecutionHostId
  hosts: TerminalQuickCommandHost[]
  refreshRemoteHost: () => void
  remoteHostLoadFailed: boolean
  remoteHostPending: boolean
} {
  const { i18n } = useTranslation()
  const language = i18n.resolvedLanguage ?? i18n.language
  const localProxyEnvironmentId = enabled ? getLocalProxyRuntimeEnvironmentId() : undefined
  const {
    executionHostId,
    loadRemote,
    localProxyState,
    localProxyConnectionGeneration,
    remoteConnectionGeneration,
    remoteEnvironmentId,
    remoteState,
    runtimeEnvironments,
    settings
  } = useAppStoreWithHostStatuses((state, statuses): TerminalQuickCommandHostState => {
    if (!enabled) {
      return DISABLED_TERMINAL_QUICK_COMMAND_HOST_STATE
    }
    const executionHostId = getExecutionHostIdForWorktree(state, worktreeId)
    const environmentId = getQuickCommandRuntimeEnvironmentId(executionHostId)
    const remoteEnvironmentId =
      environmentId === localProxyEnvironmentId ? undefined : environmentId
    return {
      executionHostId,
      loadRemote: state.loadRuntimeTerminalQuickCommands,
      localProxyState: localProxyEnvironmentId
        ? state.runtimeTerminalQuickCommands.get(localProxyEnvironmentId)
        : undefined,
      localProxyConnectionGeneration: localProxyEnvironmentId
        ? (statuses.get(localProxyEnvironmentId)?.connectionGeneration ?? 0)
        : 0,
      remoteConnectionGeneration: remoteEnvironmentId
        ? (statuses.get(remoteEnvironmentId)?.connectionGeneration ?? 0)
        : 0,
      remoteEnvironmentId,
      remoteState: remoteEnvironmentId
        ? state.runtimeTerminalQuickCommands.get(remoteEnvironmentId)
        : undefined,
      runtimeEnvironments: state.runtimeEnvironments,
      settings: state.settings
    }
  }, shallow)

  useEffect(() => {
    if (loadRemote && localProxyEnvironmentId) {
      void loadRemote(localProxyEnvironmentId)
    }
  }, [loadRemote, localProxyConnectionGeneration, localProxyEnvironmentId])

  useEffect(() => {
    if (loadRemote && remoteEnvironmentId) {
      void loadRemote(remoteEnvironmentId)
    }
  }, [loadRemote, remoteConnectionGeneration, remoteEnvironmentId])

  const refreshRemoteHost = useCallback((): void => {
    if (loadRemote && localProxyEnvironmentId) {
      void loadRemote(localProxyEnvironmentId, { force: true })
    }
    if (loadRemote && remoteEnvironmentId) {
      void loadRemote(remoteEnvironmentId, { force: true })
    }
  }, [loadRemote, localProxyEnvironmentId, remoteEnvironmentId])

  const currentProxy =
    localProxyState?.connectionGeneration === localProxyConnectionGeneration
      ? localProxyState
      : undefined
  const currentRemote =
    remoteState?.connectionGeneration === remoteConnectionGeneration ? remoteState : undefined
  const proxyPending = Boolean(localProxyEnvironmentId && currentProxy?.supported == null)
  const remotePending = Boolean(remoteEnvironmentId && currentRemote?.supported == null)
  const remoteHostPending = proxyPending || remotePending
  const remoteHostLoadFailed = Boolean(
    (proxyPending && !currentProxy?.loading && currentProxy?.error) ||
    (remotePending && !currentRemote?.loading && currentRemote?.error)
  )

  const hosts = useMemo(() => {
    readUiLanguageMemoInput(language)
    if (!enabled) {
      return DISABLED_TERMINAL_QUICK_COMMAND_HOSTS
    }
    const hostOptions = getTerminalQuickCommandHostOptions(settings, runtimeEnvironments)
    const localHost = hostOptions.find((host) => host.id === LOCAL_EXECUTION_HOST_ID)
    const result: TerminalQuickCommandHost[] = [
      createLocalTerminalQuickCommandHost(
        localHost
          ? translateHostDisplayLabel(localHost)
          : getTranslatedExecutionHostLabel(LOCAL_EXECUTION_HOST_ID),
        settings?.terminalQuickCommands,
        localProxyEnvironmentId,
        currentProxy?.supported === true ? currentProxy.commands : undefined
      )
    ]
    if (remoteEnvironmentId && currentRemote?.supported === true) {
      const remoteHostId = toRuntimeExecutionHostId(remoteEnvironmentId)
      result.push(
        createTerminalQuickCommandHost(
          remoteHostId,
          hostOptions.find((host) => host.id === remoteHostId)?.label ?? remoteEnvironmentId,
          currentRemote.commands
        )
      )
    }
    return result
  }, [
    enabled,
    language,
    currentProxy,
    currentRemote,
    localProxyEnvironmentId,
    remoteEnvironmentId,
    runtimeEnvironments,
    settings
  ])

  return {
    executionHostId,
    hosts,
    refreshRemoteHost,
    remoteHostLoadFailed,
    remoteHostPending
  }
}
