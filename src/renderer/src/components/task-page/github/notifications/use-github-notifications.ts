import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { toast } from 'sonner'
import { callRuntimeRpc } from '@/runtime/rpc/calls/runtime-rpc-call'
import { useTranslate } from '@/i18n/use-translate'
import type { RuntimeClientTarget } from '../../../../../../shared/remote-runtime/host-catalog/runtime-client-target'
import type {
  GitHubNotification,
  GitHubNotificationError,
  GitHubNotificationMutationResult,
  ListGitHubNotificationsResult
} from '../../../../../../shared/github/notifications/notification-types'

type NotificationsSnapshot = {
  notifications: GitHubNotification[]
  hasMore: boolean
  host: string | undefined
}

// Survives the inbox unmounting while an opened PR/issue covers it.
const snapshotByScope = new Map<string, NotificationsSnapshot>()

function runtimeScope(target: RuntimeClientTarget): string {
  return target.kind === 'environment' ? `runtime:${target.environmentId}` : 'local'
}

async function listNotifications(
  target: RuntimeClientTarget
): Promise<ListGitHubNotificationsResult> {
  const args = { all: true }
  return target.kind === 'environment'
    ? callRuntimeRpc<ListGitHubNotificationsResult>(target, 'github.getNotifications', args, {
        timeoutMs: 60_000
      })
    : window.api.gh.getNotifications(args)
}

type ThreadMutation = 'read' | 'done'

async function mutateThread(
  target: RuntimeClientTarget,
  mutation: ThreadMutation,
  args: { threadId: string; host?: string }
): Promise<GitHubNotificationMutationResult> {
  if (target.kind === 'environment') {
    const method =
      mutation === 'read' ? 'github.markNotificationRead' : 'github.markNotificationDone'
    return callRuntimeRpc<GitHubNotificationMutationResult>(target, method, args, {
      timeoutMs: 30_000
    })
  }
  return mutation === 'read'
    ? window.api.gh.markNotificationRead(args)
    : window.api.gh.markNotificationDone(args)
}

async function markAllRead(
  target: RuntimeClientTarget,
  args: { host?: string; lastReadAt: string }
): Promise<GitHubNotificationMutationResult> {
  return target.kind === 'environment'
    ? callRuntimeRpc<GitHubNotificationMutationResult>(
        target,
        'github.markAllNotificationsRead',
        args,
        { timeoutMs: 30_000 }
      )
    : window.api.gh.markAllNotificationsRead(args)
}

function toNotificationError(error: unknown): GitHubNotificationError {
  return {
    type: 'unknown',
    message: error instanceof Error ? error.message : String(error)
  }
}

export type GitHubNotificationsState = {
  notifications: GitHubNotification[]
  hasMore: boolean
  loading: boolean
  error: GitHubNotificationError | null
  refresh: () => void
  markRead: (notification: GitHubNotification) => void
  markDone: (notification: GitHubNotification) => void
  markAllRead: () => void
}

/** `target` must be memoized; a new identity reloads the inbox. */
export function useGitHubNotifications(target: RuntimeClientTarget): GitHubNotificationsState {
  const t = useTranslate()
  const scope = runtimeScope(target)
  const [snapshot, setSnapshot] = useState<NotificationsSnapshot | null>(
    () => snapshotByScope.get(scope) ?? null
  )
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState<GitHubNotificationError | null>(null)
  const [refreshNonce, setRefreshNonce] = useState(0)
  const generationRef = useRef(0)

  const commitSnapshot = useCallback(
    (update: (current: NotificationsSnapshot) => NotificationsSnapshot) => {
      const current = snapshotByScope.get(scope)
      if (!current) {
        return
      }
      const next = update(current)
      snapshotByScope.set(scope, next)
      setSnapshot(next)
    },
    [scope]
  )

  useEffect(() => {
    const generation = ++generationRef.current
    setSnapshot(snapshotByScope.get(scope) ?? null)
    setLoading(true)
    setError(null)
    listNotifications(target)
      .then((result) => {
        if (generation !== generationRef.current) {
          return
        }
        if (!result.ok) {
          setError(result.error)
          return
        }
        const next = {
          notifications: result.notifications,
          hasMore: result.hasMore,
          host: result.host
        }
        snapshotByScope.set(scope, next)
        setSnapshot(next)
      })
      .catch((cause: unknown) => {
        if (generation === generationRef.current) {
          setError(toNotificationError(cause))
        }
      })
      .finally(() => {
        if (generation === generationRef.current) {
          setLoading(false)
        }
      })
  }, [refreshNonce, scope, target])

  const runMutation = useCallback(
    (
      optimistic: (current: NotificationsSnapshot) => NotificationsSnapshot,
      request: (host: string | undefined) => Promise<GitHubNotificationMutationResult>,
      failureTitle: string
    ) => {
      const before = snapshotByScope.get(scope) ?? null
      if (!before) {
        return
      }
      commitSnapshot(optimistic)
      const revert = (message: string): void => {
        snapshotByScope.set(scope, before)
        setSnapshot(before)
        toast.error(failureTitle, { description: message })
      }
      request(before.host)
        .then((result) => {
          if (!result.ok) {
            revert(result.error.message)
          }
        })
        .catch((cause: unknown) => revert(toNotificationError(cause).message))
    },
    [commitSnapshot, scope]
  )

  const markRead = useCallback(
    (notification: GitHubNotification) => {
      if (!notification.unread) {
        return
      }
      runMutation(
        (current) => ({
          ...current,
          notifications: current.notifications.map((entry) =>
            entry.id === notification.id ? { ...entry, unread: false } : entry
          )
        }),
        (host) =>
          mutateThread(target, 'read', {
            threadId: notification.id,
            ...(host ? { host } : {})
          }),
        t('auto.components.TaskPage.githubNotificationsMarkReadFailed', 'Could not mark as read')
      )
    },
    [runMutation, t, target]
  )

  const markDone = useCallback(
    (notification: GitHubNotification) => {
      runMutation(
        (current) => ({
          ...current,
          notifications: current.notifications.filter((entry) => entry.id !== notification.id)
        }),
        (host) =>
          mutateThread(target, 'done', {
            threadId: notification.id,
            ...(host ? { host } : {})
          }),
        t('auto.components.TaskPage.githubNotificationsMarkDoneFailed', 'Could not mark as done')
      )
    },
    [runMutation, t, target]
  )

  const markAllReadAction = useCallback(() => {
    const lastReadAt = new Date().toISOString()
    runMutation(
      (current) => ({
        ...current,
        notifications: current.notifications.map((entry) =>
          entry.unread ? { ...entry, unread: false } : entry
        )
      }),
      (host) => markAllRead(target, { lastReadAt, ...(host ? { host } : {}) }),
      t('auto.components.TaskPage.githubNotificationsMarkAllFailed', 'Could not mark all as read')
    )
  }, [runMutation, t, target])

  const refresh = useCallback(() => setRefreshNonce((value) => value + 1), [])

  return useMemo(
    () => ({
      notifications: snapshot?.notifications ?? [],
      hasMore: snapshot?.hasMore ?? false,
      loading,
      error,
      refresh,
      markRead,
      markDone,
      markAllRead: markAllReadAction
    }),
    [error, loading, markAllReadAction, markDone, markRead, refresh, snapshot]
  )
}
