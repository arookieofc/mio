import type { ProjectThreadReplyActionsModel } from './use-mobile-tasks-project-thread-reply-actions'
import { useCallback } from 'react'
import type {
  GitHubIssueType,
  GitHubProjectField,
  GitHubProjectFieldMutationValue,
  GitHubProjectRow
} from '../mobile-tasks-view-state-types'
import { optimisticProjectFieldValue } from './mobile-tasks-project-fields'
import { splitRepositorySlug } from '../item-detail/mobile-tasks-item-mapping'
import {
  githubProjectFieldClear,
  githubProjectFieldUpdate,
  githubProjectIssueTypeUpdate,
  githubProjectIssueUpdate
} from './mobile-task-project-board-operations'

export function useMobileTasksProjectMetadataActions(model: ProjectThreadReplyActionsModel) {
  const {
    activeGitHubProjectHost,
    client,
    githubProjectTable,
    projectMutating,
    patchProjectRow,
    setProjectFieldDrafts,
    setProjectMutating,
    setProjectRowDetail,
    setProjectRowDetailError
  } = model
  const mutateProjectRowMetadata = useCallback(
    async (
      row: GitHubProjectRow,
      updates: {
        addLabels?: string[]
        removeLabels?: string[]
        addAssignees?: string[]
        removeAssignees?: string[]
      }
    ): Promise<void> => {
      if (!client || projectMutating) {
        return
      }
      const slug = splitRepositorySlug(row.content.repository)
      if (!slug || !row.content.number) {
        setProjectRowDetailError('This project item cannot be edited from mobile.')
        return
      }
      setProjectMutating(true)
      try {
        const reply = await githubProjectIssueUpdate.request(
          client,
          {
            owner: slug.owner,
            repo: slug.repo,
            host: activeGitHubProjectHost,
            number: row.content.number,
            updates
          },
          { timeoutMs: 30_000 }
        )
        const result = githubProjectIssueUpdate.interpret(reply)
        if (result.ok === false) {
          throw new Error(result.error?.message ?? 'Failed to update GitHub item')
        }
        const applyContentUpdate = (candidate: GitHubProjectRow): GitHubProjectRow => {
          const labels = new Map(candidate.content.labels.map((label) => [label.name, label]))
          for (const label of updates.addLabels ?? []) {
            if (!labels.has(label)) {
              labels.set(label, { name: label, color: '808080' })
            }
          }
          for (const label of updates.removeLabels ?? []) {
            labels.delete(label)
          }
          const assignees = new Map(
            candidate.content.assignees.map((assignee) => [assignee.login, assignee])
          )
          for (const login of updates.addAssignees ?? []) {
            if (!assignees.has(login)) {
              assignees.set(login, { login, name: null })
            }
          }
          for (const login of updates.removeAssignees ?? []) {
            assignees.delete(login)
          }
          return {
            ...candidate,
            content: {
              ...candidate.content,
              labels: [...labels.values()],
              assignees: [...assignees.values()]
            }
          }
        }
        patchProjectRow(row.id, applyContentUpdate)
        setProjectRowDetail((current) =>
          current?.provider === 'github'
            ? {
                ...current,
                labels: [
                  ...new Set([
                    ...current.labels.filter(
                      (label) => !(updates.removeLabels ?? []).includes(label)
                    ),
                    ...(updates.addLabels ?? [])
                  ])
                ],
                assignees: [
                  ...new Set([
                    ...current.assignees.filter(
                      (login) => !(updates.removeAssignees ?? []).includes(login)
                    ),
                    ...(updates.addAssignees ?? [])
                  ])
                ]
              }
            : current
        )
      } catch (err) {
        setProjectRowDetailError(err instanceof Error ? err.message : 'Failed to update item')
      } finally {
        setProjectMutating(false)
      }
    },
    [activeGitHubProjectHost, client, patchProjectRow, projectMutating]
  )

  const mutateProjectRowField = useCallback(
    async (
      row: GitHubProjectRow,
      field: GitHubProjectField,
      value: GitHubProjectFieldMutationValue | null
    ): Promise<void> => {
      if (!client || !githubProjectTable || projectMutating) {
        return
      }
      setProjectMutating(true)
      try {
        const address = {
          projectId: githubProjectTable.project.id,
          host: activeGitHubProjectHost,
          itemId: row.id,
          fieldId: field.id
        }
        const result =
          value === null
            ? githubProjectFieldClear.interpret(
                await githubProjectFieldClear.request(client, address, { timeoutMs: 30_000 })
              )
            : githubProjectFieldUpdate.interpret(
                await githubProjectFieldUpdate.request(
                  client,
                  { ...address, value },
                  { timeoutMs: 30_000 }
                )
              )
        if (result.ok === false) {
          throw new Error(result.error?.message ?? 'Failed to update project field')
        }
        const patchRow = (candidate: GitHubProjectRow): GitHubProjectRow => {
          const fieldValuesByFieldId = { ...candidate.fieldValuesByFieldId }
          if (value === null) {
            delete fieldValuesByFieldId[field.id]
          } else {
            fieldValuesByFieldId[field.id] = optimisticProjectFieldValue(field, value)
          }
          return { ...candidate, fieldValuesByFieldId }
        }
        patchProjectRow(row.id, patchRow)
        if (value === null) {
          setProjectFieldDrafts((current) => ({ ...current, [field.id]: '' }))
        }
      } catch (err) {
        setProjectRowDetailError(
          err instanceof Error ? err.message : 'Failed to update project field'
        )
      } finally {
        setProjectMutating(false)
      }
    },
    [activeGitHubProjectHost, client, githubProjectTable, patchProjectRow, projectMutating]
  )

  const mutateProjectRowIssueType = useCallback(
    async (row: GitHubProjectRow, issueType: GitHubIssueType | null): Promise<void> => {
      if (!client || projectMutating) {
        return
      }
      const slug = splitRepositorySlug(row.content.repository)
      if (row.itemType !== 'ISSUE' || !slug || !row.content.number) {
        setProjectRowDetailError('This project issue type cannot be edited from mobile.')
        return
      }
      setProjectMutating(true)
      try {
        const reply = await githubProjectIssueTypeUpdate.request(
          client,
          {
            owner: slug.owner,
            repo: slug.repo,
            host: activeGitHubProjectHost,
            number: row.content.number,
            issueTypeId: issueType?.id ?? null
          },
          { timeoutMs: 30_000 }
        )
        const result = githubProjectIssueTypeUpdate.interpret(reply)
        if (result.ok === false) {
          throw new Error(result.error?.message ?? 'Failed to update issue type')
        }
        const patchRow = (candidate: GitHubProjectRow): GitHubProjectRow => ({
          ...candidate,
          content: { ...candidate.content, issueType }
        })
        patchProjectRow(row.id, patchRow)
      } catch (err) {
        setProjectRowDetailError(err instanceof Error ? err.message : 'Failed to update issue type')
      } finally {
        setProjectMutating(false)
      }
    },
    [activeGitHubProjectHost, client, patchProjectRow, projectMutating]
  )
  return {
    ...model,
    mutateProjectRowMetadata,
    mutateProjectRowField,
    mutateProjectRowIssueType
  }
}

export type ProjectMetadataActionsModel = ReturnType<typeof useMobileTasksProjectMetadataActions>
