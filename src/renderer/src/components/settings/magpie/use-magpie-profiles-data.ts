import { useCallback, useEffect, useState } from 'react'
import { toast } from 'sonner'
import { useTranslate } from '@/i18n/use-translate'
import { callRuntimeRpc } from '@/runtime/rpc/calls/runtime-rpc-call'
import type {
  MagpieAgentSummary,
  MagpieProfilesResponse,
  MagpieProfileSummary
} from '../../../../../shared/magpie/magpie-types'
import type { RuntimeClientTarget } from '../../../../../shared/remote-runtime/host-catalog/runtime-client-target'

function toErrorMessage(cause: unknown): string {
  return cause instanceof Error ? cause.message : String(cause)
}

function buildTarget(environmentId: string | null): RuntimeClientTarget {
  return environmentId ? { kind: 'environment', environmentId } : { kind: 'local' }
}

type ProfileAction =
  | { kind: 'save'; name: string }
  | { kind: 'use'; name: string }
  | { kind: 'delete'; name: string }

async function runProfileAction(
  target: RuntimeClientTarget,
  action: ProfileAction,
  onProfiles: (profiles: MagpieProfileSummary[]) => void,
  onAgents: (agents: MagpieAgentSummary[]) => void,
  onBusyChange: (key: string | null) => void,
  messages: { saved: string; applied: string; deleted: string }
): Promise<void> {
  const busyKey = action.kind === 'save' ? 'save' : `${action.kind}:${action.name}`
  onBusyChange(busyKey)
  try {
    if (action.kind === 'use') {
      const response = await callRuntimeRpc<{
        profiles: MagpieProfileSummary[]
        agents: MagpieAgentSummary[]
      }>(target, 'magpie.useProfile', { name: action.name })
      onProfiles(response.profiles)
      onAgents(response.agents)
      toast.success(messages.applied)
      return
    }
    const method = action.kind === 'save' ? 'magpie.saveProfile' : 'magpie.deleteProfile'
    const response = await callRuntimeRpc<MagpieProfilesResponse>(target, method, {
      name: action.name
    })
    onProfiles(response.profiles)
    toast.success(action.kind === 'save' ? messages.saved : messages.deleted)
  } catch (cause) {
    toast.error(toErrorMessage(cause))
  } finally {
    onBusyChange(null)
  }
}

export function useMagpieProfilesData(
  target: RuntimeClientTarget,
  refreshNonce: number,
  onAgentsApplied: (agents: MagpieAgentSummary[]) => void
) {
  const t = useTranslate()
  const [profiles, setProfiles] = useState<MagpieProfileSummary[] | null>(null)
  const [profilesLoading, setProfilesLoading] = useState(false)
  const [profilesError, setProfilesError] = useState<string | null>(null)
  const [profileActionBusy, setProfileActionBusy] = useState<string | null>(null)

  const environmentId = target.kind === 'environment' ? target.environmentId : null

  useEffect(() => {
    const controller = new AbortController()
    setProfilesLoading(true)
    setProfilesError(null)
    void callRuntimeRpc<MagpieProfilesResponse>(
      buildTarget(environmentId),
      'magpie.profiles',
      {},
      { signal: controller.signal }
    )
      .then((res) => {
        if (!controller.signal.aborted) {
          setProfiles(res.profiles)
        }
      })
      .catch((cause: unknown) => {
        if (!controller.signal.aborted) {
          setProfilesError(toErrorMessage(cause))
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) {
          setProfilesLoading(false)
        }
      })
    return () => controller.abort()
  }, [environmentId, refreshNonce])

  const runAction = useCallback(
    (action: ProfileAction) => {
      return runProfileAction(
        buildTarget(environmentId),
        action,
        setProfiles,
        onAgentsApplied,
        setProfileActionBusy,
        {
          saved: t('settings.magpie.profiles.saved', 'Profile saved.'),
          applied: t('settings.magpie.profiles.applied', 'Profile applied.'),
          deleted: t('settings.magpie.profiles.deleted', 'Profile deleted.')
        }
      )
    },
    [environmentId, onAgentsApplied, t]
  )

  const saveProfile = useCallback((name: string) => runAction({ kind: 'save', name }), [runAction])
  const applyProfile = useCallback((name: string) => runAction({ kind: 'use', name }), [runAction])
  const deleteProfile = useCallback(
    (name: string) => runAction({ kind: 'delete', name }),
    [runAction]
  )

  return {
    profiles,
    profilesLoading,
    profilesError,
    profileActionBusy,
    saveProfile,
    applyProfile,
    deleteProfile
  }
}
