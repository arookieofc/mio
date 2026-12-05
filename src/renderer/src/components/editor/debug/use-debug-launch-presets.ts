import { useTranslate } from '@/i18n/use-translate'
import { useEffect, useRef, useState, useSyncExternalStore } from 'react'
import {
  resolveEditorHost,
  type OpenIdeaEditorContext
} from '@/lib/editor/file-operations/editor-language-host'
import { callRuntimeRpc } from '@/runtime/rpc/calls/runtime-rpc-call'
import { toRuntimeWorktreeSelector } from '@/runtime/rpc/targets/runtime-worktree-selector'
import {
  getRuntimeEnvironmentRevision,
  onRuntimeEnvironmentRevisionsPublished
} from '@/runtime/rpc/environment-revisions/runtime-environment-revision'
import type { OpenIdeaRunResult } from '../../../../../shared/rpc-contract/editor/openidea-run'
import type { DebugDiscoveredLaunchConfig } from '@/store/debug/debug-session-types'
import { invokeNative, isTauriNativeHost } from '@/web/tauri-native-host'

import { useDebugSessionStore } from '@/store/debug/use-debug-session-store'

export const MANUAL_LAUNCH_PRESET = '__manual__'
type Presets = DebugDiscoveredLaunchConfig[]

export function useDebugLaunchPresets(context: OpenIdeaEditorContext | undefined) {
  const t = useTranslate()
  const target = context && resolveEditorHost(context)
  const local = target?.kind === 'local'
  const environmentId = target?.kind === 'environment' ? target.environmentId : undefined
  const revision = useSyncExternalStore(onRuntimeEnvironmentRevisionsPublished, () =>
    environmentId ? getRuntimeEnvironmentRevision(environmentId) : undefined
  )
  const file = context?.filePath
  const root = context?.workspaceRoot
  const worktreeId = context?.worktreeId
  const workspace = JSON.stringify([local, environmentId, revision, worktreeId ?? root ?? file])
  const startSession = useDebugSessionStore((s) => s.startSession)
  const selectedId = useDebugSessionStore((s) => s.selectedLaunchPresets[workspace])
  const selection = (configs: Presets) =>
    selectedId === MANUAL_LAUNCH_PRESET
      ? null
      : (configs.find((c) => c.id === selectedId) ?? configs[0] ?? null)
  const key = JSON.stringify([local, environmentId, revision, worktreeId, root, file])
  const [result, setResult] = useState<{ key: string; configs: Presets }>()
  const request = useRef<{
    key: string
    ready: Promise<Presets>
    discover: () => Promise<Presets>
  } | null>(null)
  useEffect(() => {
    const abort = new AbortController()
    async function discover(): Promise<Presets> {
      if (!file || (!local && !environmentId)) {
        return []
      }
      const native = () =>
        local && isTauriNativeHost()
          ? invokeNative<Presets>('mio_debug_discover_launch_configs', {
              workspaceRoot: root,
              activeFile: file
            }).catch(() => [])
          : Promise.resolve<Presets>([])
      if (!worktreeId || !root) {
        return native()
      }
      const target = environmentId
        ? { kind: 'environment' as const, environmentId }
        : { kind: 'local' as const }
      const options = {
        background: true,
        wake: false,
        signal: abort.signal,
        expectedEnvironmentPairingRevision: revision
      }
      if (local && isTauriNativeHost()) {
        const status = await callRuntimeRpc<{ configured: boolean; debugPresetsProtocol?: number }>(
          target,
          'editor.openIdeaStatus',
          {},
          options
        ).catch(() => null)
        if (!status?.configured || status.debugPresetsProtocol !== 1) {
          return native()
        }
      }
      const reply = await callRuntimeRpc<OpenIdeaRunResult>(
        target,
        'editor.projectRun',
        {
          worktree: toRuntimeWorktreeSelector(worktreeId),
          operation: { kind: 'debugPresets', activeFile: file, taskProtocol: 1 }
        },
        options
      ).catch(() => null)
      return reply?.kind === 'debugPresets'
        ? [...reply.presets, ...(await native()).filter((p) => p.source !== 'launch.json')]
        : []
    }
    const ready = discover()
    request.current = { key, ready, discover }
    void ready.then((configs) => {
      if (!abort.signal.aborted) {
        setResult({ key, configs })
      }
    })
    return () => {
      request.current = null
      abort.abort()
    }
  }, [key, file, root, worktreeId, local, environmentId, revision])
  const configs = result?.key === key ? result.configs : []
  return {
    configs,
    selected: selection(configs),
    select: (id: string) => useDebugSessionStore.getState().selectLaunchPreset(workspace, id),
    loading: result?.key !== key,
    startPreset(
      preset: DebugDiscoveredLaunchConfig,
      overrides: Partial<Pick<DebugDiscoveredLaunchConfig, 'args' | 'cwd' | 'extraJson'>> = {}
    ) {
      const configure = (selected: DebugDiscoveredLaunchConfig) => ({
        ...selected,
        cwd: selected.cwd || root || undefined,
        ...overrides
      })
      const pending = request.current
      return startSession(configure(preset), context, async () => {
        if (!pending || request.current !== pending) {
          throw new Error(
            t(
              'saveBeforeRun.debugWorkspaceChanged',
              'The debug workspace changed. Select a configuration again.'
            )
          )
        }
        const refreshed = await pending.discover()
        if (
          request.current !== pending ||
          (environmentId && getRuntimeEnvironmentRevision(environmentId) !== revision)
        ) {
          throw new Error(
            t(
              'saveBeforeRun.debugWorkspaceChanged',
              'The debug workspace changed. Select a configuration again.'
            )
          )
        }
        pending.ready = Promise.resolve(refreshed)
        setResult({ key, configs: refreshed })
        const current = refreshed.find(
          (config) => config.id === preset.id && config.request === preset.request
        )
        if (!current) {
          throw new Error(
            t(
              'saveBeforeRun.debugPresetChanged',
              'The selected debug configuration changed. Select a configuration again.'
            )
          )
        }
        return configure(current)
      })
    },
    async forLaunch() {
      const pending = request.current
      if (!pending || pending.key !== key) {
        return undefined
      }
      const presets = await pending.ready
      return request.current === pending &&
        (!environmentId || getRuntimeEnvironmentRevision(environmentId) === revision)
        ? selection(presets)
        : undefined
    }
  }
}
