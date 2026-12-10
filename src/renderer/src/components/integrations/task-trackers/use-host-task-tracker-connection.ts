import { useEffect, useRef, useState } from 'react'
import { useTranslate } from '@/i18n/use-translate'
import { callRuntimeRpc } from '@/runtime/rpc/calls/runtime-rpc-call'
import { getRuntimeEnvironmentRevision } from '@/runtime/rpc/environment-revisions/runtime-environment-revision'
import { runtimeTargetForOwnerEnvironment } from '@/runtime/rpc/targets/runtime-client-target'
import { getEnvironmentRuntimeContextKey } from '@/runtime/hosts/observations/provider-runtime-context'
import { useRuntimeHostDisconnected } from '@/store/slices/runtime-status/views/use-runtime-status-view'
import type { RuntimeClientTarget } from '../../../../../shared/remote-runtime/host-catalog/runtime-client-target'
import {
  hostAcceptsIntegrationWrite,
  type HostOwnedIntegration
} from '../../../../../shared/settings/host-owned-integrations'
import { useSettingsHostLabel } from '../../settings/host-scope/use-host-setting'

type IntegrationHostRead<Status> =
  | { state: 'loading' | 'error' }
  | { state: 'ready'; status: Status; writeAllowed: boolean }

type HostVisit = { abort: AbortController; revision: number | undefined }

function requestOptions(visit: HostVisit) {
  return {
    admissionSignal: visit.abort.signal,
    expectedEnvironmentPairingRevision: visit.revision
  }
}

async function runHostMutation<Result>(
  operation: () => Promise<Result>,
  release: () => void
): Promise<Result> {
  try {
    return await operation()
  } finally {
    release()
  }
}

export function useHostTaskTrackerConnection<Status>({
  environmentId,
  available,
  integration,
  readStatus,
  refreshDefault
}: {
  environmentId: string | null
  available: boolean
  integration: HostOwnedIntegration
  readStatus: (
    target: RuntimeClientTarget,
    options: ReturnType<typeof requestOptions>
  ) => Promise<Status>
  refreshDefault: (expectedRuntimeContextKey: string) => void
}) {
  const t = useTranslate()
  const target = runtimeTargetForOwnerEnvironment(environmentId)
  const hostLabel = useSettingsHostLabel(target)
  const hostDisconnected = useRuntimeHostDisconnected(environmentId)
  const [read, setRead] = useState<IntegrationHostRead<Status>>({ state: 'loading' })
  const [attempt, setAttempt] = useState(0)
  const [busy, setBusy] = useState(false)
  const out = useRef(false)
  const visitRef = useRef<HostVisit | null>(null)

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
        ).then(({ settings }) => hostAcceptsIntegrationWrite(settings, integration))
      : Promise.resolve(true)
    void Promise.all([readStatus(target, options), writes]).then(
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
  }, [attempt, available, environmentId, integration, readStatus])

  const provider = integration === 'jira' ? 'Jira' : 'Linear'
  const unreachableNote = !available
    ? t(
        'auto.components.settings.SettingsHostScopePicker.unavailableNotice',
        'This server is no longer saved, so nothing can be shown for it. Choose another host at the top of Settings.'
      )
    : read.state === 'error' || (read.state === 'ready' && hostDisconnected)
      ? t(
          'components.integrations.taskTracker.hostUnreachable',
          "Couldn't read {{provider}} access from {{host}}.",
          { host: hostLabel, provider }
        )
      : null
  const writeBlockedNote =
    read.state === 'ready' && !read.writeAllowed
      ? t(
          'components.integrations.taskTracker.updateHostToChange',
          'Update Mio on {{host}} to change its {{provider}} access from here.',
          { host: hostLabel, provider }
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
          t(
            'components.integrations.taskTracker.notReady',
            '{{provider}} access is unavailable right now.',
            { provider }
          )
      )
    }
    if (environmentId && getRuntimeEnvironmentRevision(environmentId) !== visit.revision) {
      throw new Error(
        t(
          'components.integrations.taskTracker.pairingChanged',
          'The pairing changed. Re-check {{provider}} access before making changes.',
          { provider }
        )
      )
    }
    out.current = true
    setBusy(true)
    const options = requestOptions(visit)
    return runHostMutation(
      async () => {
        const result = await operation(options)
        if (
          !visit.abort.signal.aborted &&
          (!environmentId || getRuntimeEnvironmentRevision(environmentId) === visit.revision)
        ) {
          refreshDefault(getEnvironmentRuntimeContextKey(environmentId))
          try {
            const status = await readStatus(target, options)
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
    target,
    hostLabel,
    change
  }
}
