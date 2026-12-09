import { useEffect, useMemo, useRef } from 'react'
import { isMioWindowForegroundFocused } from '@/attention/mio-window-foreground-focus'
import { isWindowVisible } from '@/lib/window-activity/window-visibility-interval'
import { installWindowVisibilityTimeoutPoller } from '@/lib/window-activity/window-visibility-timeout-poller'
import { isRuntimeHostKnownUnreachable } from '@/runtime/hosts/connections/runtime-host-connection-state'
import { getLocalPreflightContext } from '@/runtime/hosts/preflight/local-preflight-context'
import { localPreflightContextKey } from '@/runtime/hosts/preflight/local-preflight-context-key'
import { isEnvironmentRuntimeContextKey } from '@/runtime/hosts/observations/provider-runtime-context'
import { gitLabApiFor } from '@/runtime/repository-gitlab/gitlab-owner-api'
import { getTaskPageRepoSourceContext } from '@/lib/work-items/task-repo-source-context'
import { useAppStore } from '@/store/index'
import {
  getRepoExecutionHostId,
  parseExecutionHostId
} from '../../../../shared/execution-host/execution-host'
import { isGitRepoKind } from '../../../../shared/repository/repo-kind'
import { isNotificationSourceEnabled } from '../../../../shared/notifications/notification-source-gate'
import { getTaskEligibleRepos } from '../../../../shared/work-items/task-repo-selection'
import { normalizeVisibleTaskProviders } from '../../../../shared/work-items/task-providers'
import {
  computeNextGitLabTodosPollDelayMs,
  createInitialGitLabTodoPollTrackingState,
  reconcilePolledGitLabTodos
} from './gitlab-todos-poller-state'

const CATCH_UP_MIN_INTERVAL_MS = 60_000

/**
 * Self-rescheduling background poller for pending GitLab to-dos.
 * Updates the global unread count badge and dispatches native desktop notifications on newly arrived items.
 */
export function GitLabTodosPoller(): null {
  const workspaceSessionReady = useAppStore((s) => s.workspaceSessionReady)
  const repos = useAppStore((s) => s.repos)
  const settings = useAppStore((s) => s.settings)
  const preflightStatus = useAppStore((s) => s.preflightStatus)
  const preflightStatusChecked = useAppStore((s) => s.preflightStatusChecked)
  const preflightStatusContextKey = useAppStore((s) => s.preflightStatusContextKey)
  const expectedPreflightContextKey = useAppStore((s) =>
    localPreflightContextKey(getLocalPreflightContext(s))
  )
  const remoteReachableCandidateId = useAppStore((s) => {
    const eligible = getTaskEligibleRepos(s.repos)
    const candidates =
      eligible.length > 0 ? eligible : s.repos.filter((repo) => isGitRepoKind(repo))
    const remoteCandidate = candidates.find((repo) => {
      const parsed = parseExecutionHostId(getRepoExecutionHostId(repo))
      if (parsed?.kind !== 'runtime') {
        return false
      }
      const entry = s.runtimeStatusByEnvironmentId.get(parsed.environmentId)
      return Boolean(entry?.status) && !isRuntimeHostKnownUnreachable(entry?.snapshot)
    })
    return remoteCandidate?.id ?? null
  })
  const setGitlabTodosPendingCount = useAppStore((s) => s.setGitlabTodosPendingCount)
  const bumpGitlabTodosRevision = useAppStore((s) => s.bumpGitlabTodosRevision)

  const preflightStatusCurrent =
    preflightStatusChecked && preflightStatusContextKey === expectedPreflightContextKey
  const preflightDescribesDesktop = !isEnvironmentRuntimeContextKey(expectedPreflightContextKey)
  const visibleTaskProviders = useMemo(
    () => normalizeVisibleTaskProviders(settings?.visibleTaskProviders),
    [settings?.visibleTaskProviders]
  )
  const gitlabVisible =
    visibleTaskProviders.includes('gitlab') || settings?.defaultTaskSource === 'gitlab'

  const anchorTarget = useMemo(() => {
    const eligible = getTaskEligibleRepos(repos)
    const candidates = eligible.length > 0 ? eligible : repos.filter((repo) => isGitRepoKind(repo))
    if (candidates.length === 0) {
      return null
    }
    const localCandidate = candidates.find(
      (repo) => parseExecutionHostId(getRepoExecutionHostId(repo))?.kind !== 'runtime'
    )
    if (
      localCandidate &&
      preflightDescribesDesktop &&
      preflightStatusCurrent &&
      preflightStatus?.glab?.authenticated === true
    ) {
      return localCandidate
    }
    const remoteCandidate = remoteReachableCandidateId
      ? (candidates.find((repo) => repo.id === remoteReachableCandidateId) ?? null)
      : null
    if (remoteCandidate && gitlabVisible) {
      if (
        !preflightDescribesDesktop &&
        preflightStatusCurrent &&
        preflightStatus?.glab?.authenticated === false
      ) {
        return null
      }
      return remoteCandidate
    }
    return null
  }, [
    gitlabVisible,
    preflightDescribesDesktop,
    preflightStatus?.glab?.authenticated,
    preflightStatusCurrent,
    remoteReachableCandidateId,
    repos
  ])

  const trackingRef = useRef(createInitialGitLabTodoPollTrackingState())
  const consecutiveFailuresRef = useRef(0)

  useEffect(() => {
    if (
      workspaceSessionReady &&
      preflightDescribesDesktop &&
      preflightStatusCurrent &&
      preflightStatus?.glab?.authenticated === false &&
      anchorTarget === null
    ) {
      setGitlabTodosPendingCount(0)
      trackingRef.current = createInitialGitLabTodoPollTrackingState()
    }
  }, [
    anchorTarget,
    preflightDescribesDesktop,
    preflightStatus?.glab?.authenticated,
    preflightStatusCurrent,
    setGitlabTodosPendingCount,
    workspaceSessionReady
  ])

  useEffect(() => {
    if (!workspaceSessionReady || !anchorTarget) {
      return
    }
    let cancelled = false

    const runPoll = async (): Promise<void> => {
      if (cancelled) {
        return
      }
      const selector = {
        repoPath: anchorTarget.path,
        repoId: anchorTarget.id,
        sourceContext: getTaskPageRepoSourceContext(anchorTarget, 'gitlab'),
        repoOwnerExecutionHostId: getRepoExecutionHostId(anchorTarget)
      }
      try {
        const todos = await gitLabApiFor(selector).todos({
          ...selector,
          state: 'pending',
          background: true
        })
        if (cancelled) {
          return
        }
        consecutiveFailuresRef.current = 0
        setGitlabTodosPendingCount(todos.length)

        const { nextState, newTodos } = reconcilePolledGitLabTodos(trackingRef.current, todos)
        trackingRef.current = nextState

        if (newTodos.length > 0) {
          bumpGitlabTodosRevision()
          const storeState = useAppStore.getState()
          const notificationSettings = storeState.settings?.notifications
          const suppressInTasks =
            notificationSettings?.suppressWhenFocused === true &&
            isMioWindowForegroundFocused() &&
            storeState.activeView === 'tasks'
          const sourceAllowed = notificationSettings
            ? isNotificationSourceEnabled(notificationSettings, 'gitlab-todo', undefined)
            : true

          if (!suppressInTasks && sourceAllowed && window.api?.notifications?.dispatch) {
            const newest = [...newTodos].sort((a, b) =>
              (b.updatedAt ?? '').localeCompare(a.updatedAt ?? '')
            )[0]
            if (newest) {
              void window.api.notifications.dispatch({
                source: 'gitlab-todo',
                notificationId: `gitlab-todo:${newest.id}`,
                attentionKey: `gitlab-todo:${newest.id}`,
                gitlabTodoCount: newTodos.length,
                gitlabTodoActionName: newest.actionName,
                gitlabTodoTitle: newest.targetTitle,
                gitlabTodoBody: newest.body,
                gitlabTodoProjectPath: newest.projectPath
              })
            }
          }
        }
      } catch {
        if (!cancelled) {
          consecutiveFailuresRef.current += 1
        }
      }
    }

    const cleanup = installWindowVisibilityTimeoutPoller({
      run: runPoll,
      cooldownMs: CATCH_UP_MIN_INTERVAL_MS,
      getDelayMs: () =>
        computeNextGitLabTodosPollDelayMs({
          focused: isMioWindowForegroundFocused(),
          visible: isWindowVisible(),
          consecutiveFailures: consecutiveFailuresRef.current
        })
    })

    return () => {
      cancelled = true
      cleanup()
    }
  }, [anchorTarget, bumpGitlabTodosRevision, setGitlabTodosPendingCount, workspaceSessionReady])

  return null
}
