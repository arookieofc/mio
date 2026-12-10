import {
  observeTaskPageLinearIssueCollection,
  observeTaskPageLinearMetadata
} from '../task-page-linear-collection-observers'
import { translate } from '@/i18n/i18n'
import type { TaskPageLinearInMioEffectsModel } from '../issues/use-task-page-linear-in-mio-effects'
import { useEffect } from 'react'
import { LINEAR_ITEM_LIMIT } from '../../task-page-source-context'
import { useTaskSearchDebouncedApply } from '../../use-task-search-debounced-apply'
import { clampLinearIssueListLimit } from '../../../../../../shared/linear/issue-read-limits'
import { useTaskPageLinearCustomViewEffects } from '../views/use-task-page-linear-custom-view-effects'

export function useTaskPageLinearCollectionEffects(model: TaskPageLinearInMioEffectsModel) {
  const {
    setTaskResumeState,
    getCachedLinearProjects,
    listLinearProjectsFromStore,
    fetchLinearProject,
    listLinearProjectIssues,
    linearConnected,
    selectedLinearWorkspaceId,
    taskSource,
    linearTaskSourceContext,
    taskResumeApplied,
    linearMode,
    linearRefreshNonce,
    linearProjectSearchInput,
    appliedLinearProjectSearch,
    setAppliedLinearProjectSearch,
    setLinearProjectsResult,
    setLinearProjectsLoading,
    setLinearProjectsError,
    selectedLinearProject,
    setSelectedLinearProject,
    setSelectedLinearProjectDetail,
    setLinearProjectDetailLoading,
    setLinearProjectDetailError,
    linearProjectTab,
    setLinearProjectIssuesResult,
    linearProjectIssueResult: { read: consumeLinearRead, setLoading: finishLinearLoading },
    linearProjectIssueLimit,
    setLinearProjectIssuesLoading,
    setLinearProjectIssuesError,
    setLinearProjectParentView
  } = model
  useTaskSearchDebouncedApply(
    linearProjectSearchInput,
    taskResumeApplied,
    setAppliedLinearProjectSearch
  )
  useEffect(() => {
    if (!taskResumeApplied || taskSource !== 'linear' || linearMode !== 'projects') {
      return
    }
    if (!linearConnected || selectedLinearProject) {
      return
    }
    const query = appliedLinearProjectSearch.trim()
    const cached = getCachedLinearProjects(query || undefined, LINEAR_ITEM_LIMIT, undefined, {
      sourceContext: linearTaskSourceContext
    })
    if (cached) {
      setLinearProjectsResult(cached)
    }
    const force = linearRefreshNonce > 0
    setLinearProjectsLoading(force || cached === null)
    setLinearProjectsError(null)
    return observeTaskPageLinearMetadata(
      listLinearProjectsFromStore(query || undefined, LINEAR_ITEM_LIMIT, undefined, {
        force,
        sourceContext: linearTaskSourceContext
      }),
      setLinearProjectsResult,
      setLinearProjectsLoading,
      setLinearProjectsError
    )
  }, [
    taskResumeApplied,
    taskSource,
    linearMode,
    linearConnected,
    selectedLinearWorkspaceId,
    selectedLinearProject,
    appliedLinearProjectSearch,
    linearRefreshNonce,
    getCachedLinearProjects,
    listLinearProjectsFromStore,
    linearTaskSourceContext,
    setLinearProjectsError,
    setLinearProjectsLoading,
    setLinearProjectsResult
  ])
  useEffect(() => {
    if (!selectedLinearProject?.workspaceId) {
      setSelectedLinearProjectDetail(null)
      return
    }
    setLinearProjectDetailLoading(true)
    setLinearProjectDetailError(null)
    return observeTaskPageLinearMetadata(
      fetchLinearProject(selectedLinearProject.id, selectedLinearProject.workspaceId, {
        force: linearRefreshNonce > 0,
        sourceContext: linearTaskSourceContext
      }),
      setSelectedLinearProjectDetail,
      setLinearProjectDetailLoading,
      setLinearProjectDetailError,
      (project) => {
        if (!project) {
          setSelectedLinearProject(null)
          setLinearProjectParentView(null)
          setLinearProjectDetailError(null)
          setLinearProjectsError(
            translate('taskProviders.linear.projectNotFound', 'Project was not found.')
          )
          setTaskResumeState({ linearContext: undefined })
        }
      }
    )
  }, [
    fetchLinearProject,
    linearRefreshNonce,
    selectedLinearProject,
    setTaskResumeState,
    linearTaskSourceContext,
    setSelectedLinearProject,
    setLinearProjectDetailLoading,
    setSelectedLinearProjectDetail,
    setLinearProjectParentView,
    setLinearProjectDetailError,
    setLinearProjectsError
  ])
  useEffect(() => {
    if (!selectedLinearProject?.workspaceId || linearProjectTab !== 'issues') {
      return
    }
    setLinearProjectIssuesLoading(true)
    setLinearProjectIssuesError(null)
    const effectiveLimit = clampLinearIssueListLimit(linearProjectIssueLimit)
    const request = listLinearProjectIssues(
      selectedLinearProject.id,
      selectedLinearProject.workspaceId,
      effectiveLimit,
      {
        force: linearRefreshNonce > 0,
        sourceContext: linearTaskSourceContext
      }
    )
    return observeTaskPageLinearIssueCollection(request, {
      read: consumeLinearRead,
      setLoading: finishLinearLoading
    })
  }, [
    consumeLinearRead,
    finishLinearLoading,
    linearProjectIssueLimit,
    linearProjectTab,
    linearRefreshNonce,
    listLinearProjectIssues,
    linearTaskSourceContext,
    selectedLinearProject,
    setLinearProjectIssuesError,
    setLinearProjectIssuesResult,
    setLinearProjectIssuesLoading
  ])
  return useTaskPageLinearCustomViewEffects(model)
}
export type TaskPageLinearCollectionEffectsModel = ReturnType<
  typeof useTaskPageLinearCollectionEffects
>
