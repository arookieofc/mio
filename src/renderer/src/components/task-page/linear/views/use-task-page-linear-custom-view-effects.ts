import {
  observeTaskPageLinearIssueCollection,
  observeTaskPageLinearMetadata
} from '../task-page-linear-collection-observers'
import type { TaskPageLinearInMioEffectsModel } from '../issues/use-task-page-linear-in-mio-effects'
import { useEffect } from 'react'

import { LINEAR_ITEM_LIMIT } from '../../task-page-source-context'
import type { LinearCollectionResult } from '../../../../../../shared/linear/workspace-types'
import type {
  LinearCustomViewSummary,
  LinearCustomViewModel
} from '../../../../../../shared/linear/project-types'
import { clampLinearIssueListLimit } from '../../../../../../shared/linear/issue-read-limits'
export function useTaskPageLinearCustomViewEffects(model: TaskPageLinearInMioEffectsModel) {
  const {
    getCachedLinearCustomViews,
    listLinearCustomViews,
    listLinearCustomViewIssues,
    listLinearCustomViewProjects,
    linearConnected,
    selectedLinearWorkspaceId,
    taskSource,
    linearTaskSourceContext,
    taskResumeApplied,
    selectedLinearIssueId,
    selectedLinearIssueCanFloat,
    setSelectedLinearIssue,
    linearSelectionRequest,
    linearMode,
    linearRefreshNonce,
    setLinearCustomViewsResult,
    setLinearCustomViewsLoading,
    setLinearCustomViewsError,
    selectedLinearCustomView,
    setLinearCustomViewIssuesResult,
    linearCustomViewIssueResult: { read: consumeLinearRead, setLoading: finishLinearLoading },
    linearCustomViewIssueLimit,
    setLinearCustomViewProjectsResult,
    setLinearCustomViewContentsLoading,
    setLinearCustomViewContentsError,
    filteredLinearIssues
  } = model
  useEffect(() => {
    if (!taskResumeApplied || taskSource !== 'linear' || linearMode !== 'views') {
      return
    }
    if (!linearConnected || selectedLinearCustomView) {
      return
    }
    const cachedResults = LINEAR_CUSTOM_VIEW_MODELS.map((model) =>
      getCachedLinearCustomViews(model, LINEAR_ITEM_LIMIT, undefined, {
        sourceContext: linearTaskSourceContext
      })
    )
    const allCached = cachedResults.every(
      (result): result is LinearCollectionResult<LinearCustomViewSummary> => result !== null
    )
    if (allCached) {
      setLinearCustomViewsResult(mergeLinearCollectionResults(cachedResults))
    }
    const force = linearRefreshNonce > 0
    setLinearCustomViewsLoading(force || !allCached)
    setLinearCustomViewsError(null)
    // Why: the Views tab already has a Model column, so list both models rather than add a redundant Issues/Projects switch.
    return observeTaskPageLinearMetadata(
      Promise.all(
        LINEAR_CUSTOM_VIEW_MODELS.map((model) =>
          listLinearCustomViews(model, LINEAR_ITEM_LIMIT, undefined, {
            force,
            sourceContext: linearTaskSourceContext
          })
        )
      ),
      (result) => setLinearCustomViewsResult(mergeLinearCollectionResults(result)),
      setLinearCustomViewsLoading,
      setLinearCustomViewsError
    )
  }, [
    taskResumeApplied,
    taskSource,
    linearMode,
    linearConnected,
    selectedLinearWorkspaceId,
    selectedLinearCustomView,
    linearRefreshNonce,
    getCachedLinearCustomViews,
    listLinearCustomViews,
    linearTaskSourceContext,
    setLinearCustomViewsError,
    setLinearCustomViewsLoading,
    setLinearCustomViewsResult
  ])
  useEffect(() => {
    if (!selectedLinearCustomView?.workspaceId) {
      setLinearCustomViewIssuesResult({
        items: []
      })
      setLinearCustomViewProjectsResult({
        items: []
      })
      return
    }
    setLinearCustomViewContentsLoading(true)
    setLinearCustomViewContentsError(null)
    const issueLimit = clampLinearIssueListLimit(linearCustomViewIssueLimit)
    if (selectedLinearCustomView.model === 'issue') {
      return observeTaskPageLinearIssueCollection(
        listLinearCustomViewIssues(
          selectedLinearCustomView.id,
          selectedLinearCustomView.workspaceId,
          issueLimit,
          { force: linearRefreshNonce > 0, sourceContext: linearTaskSourceContext }
        ),
        { read: consumeLinearRead, setLoading: finishLinearLoading }
      )
    }
    return observeTaskPageLinearMetadata(
      listLinearCustomViewProjects(
        selectedLinearCustomView.id,
        selectedLinearCustomView.workspaceId,
        LINEAR_ITEM_LIMIT,
        { force: linearRefreshNonce > 0, sourceContext: linearTaskSourceContext }
      ),
      setLinearCustomViewProjectsResult,
      setLinearCustomViewContentsLoading,
      setLinearCustomViewContentsError
    )
  }, [
    consumeLinearRead,
    finishLinearLoading,
    linearRefreshNonce,
    linearCustomViewIssueLimit,
    listLinearCustomViewIssues,
    listLinearCustomViewProjects,
    linearTaskSourceContext,
    selectedLinearCustomView,
    setLinearCustomViewContentsLoading,
    setLinearCustomViewContentsError,
    setLinearCustomViewProjectsResult,
    setLinearCustomViewIssuesResult
  ])
  useEffect(() => {
    if (!taskResumeApplied || taskSource !== 'linear' || !selectedLinearIssueId) {
      return
    }
    // Why: an observed invalid selection can clear only the request it observed.
    if (
      !linearConnected ||
      (!selectedLinearIssueCanFloat &&
        !filteredLinearIssues.some((issue) => issue.id === selectedLinearIssueId))
    ) {
      setSelectedLinearIssue(null, { expectedSelection: linearSelectionRequest })
    }
  }, [
    setSelectedLinearIssue,
    linearSelectionRequest,
    filteredLinearIssues,
    linearConnected,
    selectedLinearIssueCanFloat,
    selectedLinearIssueId,
    taskResumeApplied,
    taskSource
  ])
  return model
}

const LINEAR_CUSTOM_VIEW_MODELS = ['issue', 'project'] satisfies readonly LinearCustomViewModel[]

function mergeLinearCollectionResults<T>(
  results: LinearCollectionResult<T>[]
): LinearCollectionResult<T> {
  const errors = results.flatMap((result) => result.errors ?? [])
  return {
    items: results.flatMap((result) => result.items),
    ...(errors.length > 0 ? { errors } : {}),
    ...(results.some((result) => result.hasMore) ? { hasMore: true } : {})
  }
}
