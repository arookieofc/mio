import { useCallback, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { useMountedRef } from '@/hooks/useMountedRef'
import { usePRCheckRefreshOwner } from '@/lib/work-items/github/use-pr-check-refresh-owner'
import {
  canUseGitHubRepoContext,
  type GitHubRuntimeHost
} from '@/lib/work-items/github/github-source-runtime-context'
import type { PRCheckDetail } from '../../../../shared/github/checks/check-types'
import type {
  GitHubWorkItem,
  GitHubWorkItemDetails
} from '../../../../shared/github/work-items/work-item-types'
import { githubRepoIdentityKey } from '../../../../shared/github/repositories/repository-identity-key'
import {
  getTaskSourceCacheScope,
  type TaskSourceContext
} from '../../../../shared/work-items/task-source-context'
import { resolvePullRequestRepo } from './github-work-item-identity'
import { getCheckDetailsKey } from './pr-check-presentation'
import {
  createGitHubChecksTabState,
  resolveGitHubChecksTabState,
  toggleGitHubChecksTabExpandedKey,
  type GitHubChecksContextOwner
} from './github-checks-tab-state'
import { refreshGitHubChecks } from './github-checks-refresh'
import { rerunGitHubChecks } from './github-checks-rerun'
import { requestGitHubCheckRunDetails } from './github-check-details-request'

export type GitHubChecksTabCopy = {
  refresh: Parameters<typeof refreshGitHubChecks>[2]
  rerun: Parameters<typeof rerunGitHubChecks>[4]
  details: Parameters<typeof requestGitHubCheckRunDetails>[3]
}

export type GitHubChecksTabProps = Pick<
  Parameters<typeof useGitHubChecksTab>[0],
  'item' | 'repoPath' | 'repoId' | 'sourceContext' | 'onChecksUpdated'
> & {
  headSha: string | undefined
  checks: GitHubWorkItemDetails['checks']
  loading: boolean
  variant?: 'compact' | 'page'
}

export function useGitHubChecksTab({
  item,
  checks,
  repoId,
  repoPath,
  headSha,
  sourceContext,
  runtimeHost,
  onChecksUpdated,
  copy
}: {
  item: GitHubWorkItem
  checks: PRCheckDetail[] | null | undefined
  repoId: string | null
  repoPath: string | null
  headSha?: string
  sourceContext?: TaskSourceContext | null
  runtimeHost: GitHubRuntimeHost | null
  onChecksUpdated: (checks: PRCheckDetail[]) => void
  copy: GitHubChecksTabCopy
}) {
  const { checkOwner, onOwnerUpdated } = usePRCheckRefreshOwner(item, sourceContext)
  const mountedRef = useMountedRef()
  const prRepo = useMemo(() => resolvePullRequestRepo(item), [item])
  const nextCheckDetailsRequestIdRef = useRef(0)
  const contextKey = [
    sourceContext ? getTaskSourceCacheScope(sourceContext) : 'local',
    repoId ?? item.repoId ?? '',
    repoPath ?? '',
    prRepo ? githubRepoIdentityKey(prRepo) : '',
    item.id,
    item.number,
    headSha ?? ''
  ].join('\0')
  const [checksState, setChecksState] = useState(() =>
    createGitHubChecksTabState(checks, contextKey)
  )
  const resolved = resolveGitHubChecksTabState(checksState, checks, contextKey)
  const committedChecksContextOwnerRef = useRef(resolved.contextOwner)
  const nextChecksRefreshRequestIdRef = useRef(0)
  const activeChecksRefreshRequestIdRef = useRef<number | null>(null)
  const [refreshingOwner, setRefreshingOwner] = useState<{
    contextOwner: GitHubChecksContextOwner
    requestId: number
  } | null>(null)
  const [rerunningOwner, setRerunningOwner] = useState<GitHubChecksContextOwner | null>(null)
  const refreshing = refreshingOwner?.contextOwner === resolved.contextOwner
  const rerunning = rerunningOwner === resolved.contextOwner
  useLayoutEffect(() => {
    committedChecksContextOwnerRef.current = resolved.contextOwner
  }, [resolved.contextOwner])
  if (resolved !== checksState) {
    // Reset before paint when upstream replaces the source so old checks and details never flash.
    setChecksState(resolved)
  }
  const { localChecks, expandedCheckKey, detailsByCheckKey } = resolved
  const list = useMemo(() => localChecks ?? checks ?? [], [checks, localChecks])
  const canUseChecksRepoContext = canUseGitHubRepoContext(repoPath, sourceContext)
  const context = useMemo(
    () => ({
      item,
      sourceContext,
      runtimeHost,
      repoId,
      repoPath,
      prRepo,
      mountedRef,
      setChecksState,
      canUseChecksRepoContext
    }),
    [
      canUseChecksRepoContext,
      item,
      mountedRef,
      prRepo,
      repoId,
      repoPath,
      runtimeHost,
      sourceContext
    ]
  )
  const refreshContext = useMemo(
    () => ({
      ...context,
      item: checkOwner,
      headSha: checkOwner.headSha,
      committedChecksContextOwnerRef,
      nextChecksRefreshRequestIdRef,
      activeChecksRefreshRequestIdRef,
      setRefreshingOwner,
      onOwnerUpdated,
      onChecksUpdated
    }),
    [checkOwner, context, onChecksUpdated, onOwnerUpdated]
  )
  const handleRefresh = useCallback(
    (owner?: GitHubChecksContextOwner) => refreshGitHubChecks(refreshContext, owner, copy.refresh),
    [copy.refresh, refreshContext]
  )
  const handleRerun = useCallback(
    (failedOnly: boolean) =>
      rerunGitHubChecks(
        { ...refreshContext, setRerunningOwner },
        failedOnly,
        rerunning,
        handleRefresh,
        copy.rerun
      ),
    [copy.rerun, handleRefresh, refreshContext, rerunning]
  )
  const requestCheckDetails = useCallback(
    (check: PRCheckDetail, key: string) =>
      requestGitHubCheckRunDetails(
        { ...context, nextCheckDetailsRequestIdRef },
        check,
        key,
        copy.details
      ),
    [context, copy.details]
  )
  const handleToggleCheckDetails = useCallback(
    (check: PRCheckDetail) => {
      const key = getCheckDetailsKey(check)
      setChecksState((current) => toggleGitHubChecksTabExpandedKey(current, key))
      if (!detailsByCheckKey[key]) {
        requestCheckDetails(check, key)
      }
    },
    [detailsByCheckKey, requestCheckDetails]
  )
  return {
    checkOwner,
    canUseChecksRepoContext,
    checkDetailsContextKey: contextKey,
    list,
    expandedCheckKey,
    detailsByCheckKey,
    refreshing,
    rerunning,
    handleRefresh,
    handleRerun,
    requestCheckDetails,
    handleToggleCheckDetails
  }
}
