import {
  projectMobileTaskMetadata,
  type MobileTaskMetadataUpdate
} from './mobile-task-metadata-projection'
import { withGitHubTargetOperation } from '../../source-control/review/github-operations/github-work-item-operation'
import { requireGitHubTaskTarget } from './github-task-identity'
import type { ProjectFileMergeActionsModel } from '../project-board/use-mobile-tasks-project-file-merge-actions'
import { useCallback } from 'react'
import type { TaskItem } from '../mobile-tasks-project-workspace-types'
import {
  githubIssueUpdate,
  gitlabIssueUpdate,
  gitlabMergeRequestStateUpdate
} from './mobile-task-item-state-operations'

export function useMobileTasksGitlabGithubStatusActions<
  Model extends Pick<
    ProjectFileMergeActionsModel,
    | 'claimPublication'
    | 'client'
    | 'detailPayload'
    | 'captureTaskListRefresh'
    | 'tryBeginMutation'
    | 'setActionItem'
    | 'setDetailPayload'
    | 'setError'
    | 'setItemAddAssigneesDraft'
    | 'setItemAddLabelsDraft'
    | 'setItemRemoveAssigneesDraft'
    | 'setItemRemoveLabelsDraft'
    | 'setItems'
  >
>(model: Model) {
  const {
    claimPublication,
    client,
    detailPayload,
    captureTaskListRefresh,
    tryBeginMutation,
    setActionItem,
    setDetailPayload,
    setError,
    setItemAddAssigneesDraft,
    setItemAddLabelsDraft,
    setItemRemoveAssigneesDraft,
    setItemRemoveLabelsDraft,
    setItems
  } = model
  const toggleGitLabStatus = useCallback(
    async (item: Extract<TaskItem, { provider: 'gitlab' }>): Promise<void> => {
      if (!client || item.source.state === 'merged') {
        return
      }
      const finish = tryBeginMutation()
      if (!finish) {
        return
      }
      const refreshList = captureTaskListRefresh()
      setError('')
      const nextState = item.source.state === 'closed' ? 'opened' : 'closed'
      try {
        const updated =
          item.source.type === 'issue'
            ? gitlabIssueUpdate.interpret(
                await gitlabIssueUpdate.request(client, {
                  repo: `id:${item.source.repoId}`,
                  number: item.source.number,
                  updates: { state: nextState },
                  projectRef: item.source.projectRef
                })
              )
            : gitlabMergeRequestStateUpdate.interpret(
                await gitlabMergeRequestStateUpdate.request(client, {
                  repo: `id:${item.source.repoId}`,
                  iid: item.source.number,
                  state: nextState,
                  projectRef: item.source.projectRef
                })
              )
        if (updated.ok === false) {
          throw new Error(updated.error ?? 'Failed to update GitLab item')
        }
        setActionItem(null)
        refreshList()
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to update GitLab item')
      } finally {
        finish()
      }
    },
    [client, captureTaskListRefresh, tryBeginMutation]
  )

  const updateGitHubIssueMetadata = useCallback(
    async (
      item: Extract<TaskItem, { provider: 'github' }>,
      updates: MobileTaskMetadataUpdate
    ): Promise<void> => {
      if (!client) {
        return
      }
      const finish = tryBeginMutation()
      if (!finish) {
        return
      }
      const refreshList = captureTaskListRefresh()
      setError('')
      const isCurrent = claimPublication(item)
      try {
        const target = requireGitHubTaskTarget(item.source)
        const params = { repo: `id:${item.source.repoId}`, number: item.source.number, updates }
        const reply = await withGitHubTargetOperation({
          client,
          params,
          ownerRepo: target.repository,
          issueTarget: target,
          send: (selected, exact, options) =>
            githubIssueUpdate.request(selected, { ...params, ...exact }, options)
        })
        const result = githubIssueUpdate.interpret(reply)
        if (result.ok === false) {
          throw new Error(result.error ?? 'Failed to update GitHub issue')
        }

        refreshList()
        if (!isCurrent()) {
          return
        }
        const { updateItem, updateDetail } = projectMobileTaskMetadata(item, updates, detailPayload)
        setActionItem(updateItem)
        setItems((current) => current.map(updateItem))
        setDetailPayload(updateDetail)
        setItemAddLabelsDraft('')
        setItemRemoveLabelsDraft('')
        setItemAddAssigneesDraft('')
        setItemRemoveAssigneesDraft('')
      } catch (err) {
        if (!isCurrent()) {
          return
        }
        setError(err instanceof Error ? err.message : 'Failed to update GitHub issue')
      } finally {
        finish()
      }
    },
    [claimPublication, client, detailPayload, captureTaskListRefresh, tryBeginMutation]
  )
  return { ...model, toggleGitLabStatus, updateGitHubIssueMetadata }
}

export type GitlabGithubStatusActionsModel = ProjectFileMergeActionsModel &
  ReturnType<typeof useMobileTasksGitlabGithubStatusActions>
