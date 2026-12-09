import { useEffect, useRef, useState } from 'react'
import { useTranslate } from '@/i18n/use-translate'
import {
  linearConnectForTarget,
  linearDisconnectWorkspaceForTarget,
  linearStatusForTarget,
  linearTestConnectionForTarget
} from '@/runtime/linear/runtime-linear-client'
import { callRuntimeRpc } from '@/runtime/rpc/calls/runtime-rpc-call'
import { getRuntimeEnvironmentRevision } from '@/runtime/rpc/environment-revisions/runtime-environment-revision'
import { runtimeTargetForOwnerEnvironment } from '@/runtime/rpc/targets/runtime-client-target'
import { getEnvironmentRuntimeContextKey } from '@/runtime/hosts/observations/provider-runtime-context'
import { useAppStore } from '@/store'
import { useRuntimeHostDisconnected } from '@/store/slices/runtime-status/views/use-runtime-status-view'
import { errorMessage } from '../../../../../shared/errors/error-message'
import type { LinearConnectionStatus } from '../../../../../shared/linear/workspace-types'
import { hostAcceptsLinearAccountWrites } from '../../../../../shared/settings/host-owned-integrations'
import { useSettingsHostLabel } from '../../settings/host-scope/use-host-setting'

type LinearHostRead =
  | { state: 'loading' | 'error' }
  | { state: 'ready'; status: LinearConnectionStatus; writeAllowed: boolean }

type LinearHostVisit = { abort: AbortController; revision: number | undefined }

function requestOptions(visit: LinearHostVisit) {
  return {
    admissionSignal: visit.abort.signal,
    expectedEnvironmentPairingRevision: visit.revision
  }
}

async function runLinearHostMutation<Result>(
  operation: () => Promise<Result>,
  release: () => void
): Promise<Result> {
  try {
    return await operation()
  } finally {
    release()
  }
}

export function useHostLinearConnection(environmentId: string | null, available: boolean) {
  const t = useTranslate()
  const target = runtimeTargetForOwnerEnvironment(environmentId)
  const hostLabel = useSettingsHostLabel(target)
  const hostDisconnected = useRuntimeHostDisconnected(environmentId)
  const [read, setRead] = useState<LinearHostRead>({ state: 'loading' })
  const [attempt, setAttempt] = useState(0)
  const [busy, setBusy] = useState(false)
  const out = useRef(false)
  const visitRef = useRef<LinearHostVisit | null>(null)

  useEffect(() => {
    if (!available) {
      return
    }
    const target = runtimeTargetForOwnerEnvironment(environmentId)
    const abort = new AbortController()
    const visit = {
      abort,
      revision: environmentId ? getRuntimeEnvironmentRevision(environmentId) : undefined
    }
    visitRef.current = visit
    const options = requestOptions(visit)
    const writes = environmentId
      ? callRuntimeRpc<{ settings: Readonly<Record<string, unknown>> }>(
          target,
          'settings.get',
          undefined,
          { timeoutMs: 15_000, ...options }
        ).then(({ settings }) => hostAcceptsLinearAccountWrites(settings))
      : Promise.resolve(true)
    void Promise.all([linearStatusForTarget(target, options), writes]).then(
      ([status, writeAllowed]) => {
        if (!abort.signal.aborted) {
          setRead({ state: 'ready', status, writeAllowed })
        }
      },
      () => {
        if (!abort.signal.aborted) {
          setRead({ state: 'error' })
        }
      }
    )
    return () => {
      visitRef.current = null
      abort.abort()
    }
  }, [attempt, available, environmentId])

  const unreachableNote = !available
    ? t(
        'auto.components.settings.SettingsHostScopePicker.unavailableNotice',
        'This server is no longer saved, so nothing can be shown for it. Choose another host at the top of Settings.'
      )
    : read.state === 'error' || (read.state === 'ready' && hostDisconnected)
      ? t(
          'components.integrations.linear.hostUnreachable',
          "Couldn't read Linear access from {{host}}.",
          { host: hostLabel }
        )
      : null
  const writeBlockedNote =
    read.state === 'ready' && !read.writeAllowed
      ? t(
          'components.integrations.linear.updateHostToChange',
          'Update Mio on {{host}} to change its Linear access from here.',
          { host: hostLabel }
        )
      : null

  const change = async <Result>(
    operation: (options: ReturnType<typeof requestOptions>) => Promise<Result>
  ) => {
    const visit = visitRef.current
    if (out.current || unreachableNote || read.state !== 'ready' || !read.writeAllowed || !visit) {
      throw new Error(
        writeBlockedNote ??
          unreachableNote ??
          t('components.integrations.linear.notReady', 'Linear access is unavailable right now.')
      )
    }
    if (environmentId && getRuntimeEnvironmentRevision(environmentId) !== visit.revision) {
      throw new Error(
        t(
          'components.integrations.linear.pairingChanged',
          'The pairing changed. Re-check Linear access before making changes.'
        )
      )
    }
    out.current = true
    setBusy(true)
    const options = requestOptions(visit)
    return runLinearHostMutation(
      async () => {
        const result = await operation(options)
        if (!visit.abort.signal.aborted) {
          const { checkLinearConnection } = useAppStore.getState()
          void checkLinearConnection(true, getEnvironmentRuntimeContextKey(environmentId))
          try {
            const status = await linearStatusForTarget(target, options)
            if (!visit.abort.signal.aborted) {
              setRead({ ...read, status })
            }
          } catch {
            if (!visit.abort.signal.aborted) {
              setRead({ state: 'error' })
            }
          }
        }
        return result
      },
      () => {
        out.current = false
        if (!visit.abort.signal.aborted) {
          setBusy(false)
        }
      }
    )
  }
  const asConnectionError = (error: unknown) => ({ ok: false as const, error: errorMessage(error) })

  return {
    status: !unreachableNote && read.state === 'ready' ? read.status : null,
    checking: available && read.state === 'loading',
    busy,
    unreachableNote,
    writeBlockedNote,
    recheck: available
      ? () => {
          if (out.current) {
            return
          }
          setRead({ state: 'loading' })
          setAttempt((previous) => previous + 1)
        }
      : undefined,
    host: {
      label: hostLabel,
      remote: environmentId !== null,
      connect: (apiKey: string) =>
        change((options) => linearConnectForTarget(target, apiKey, options)).catch(
          asConnectionError
        )
    },
    test: (workspaceId: string) =>
      change((options) => linearTestConnectionForTarget(target, workspaceId, options)).catch(
        asConnectionError
      ),
    disconnect: (workspaceId: string) =>
      change((options) => linearDisconnectWorkspaceForTarget(target, workspaceId, options))
  }
}
