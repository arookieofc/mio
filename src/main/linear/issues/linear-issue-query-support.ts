import { sortByUpdatedAtDescending } from '../../../shared/collections/updated-at-order'
import type { LinearIssue } from '../../../shared/linear/issue-types'
import type { LinearWorkspaceSelection } from '../../../shared/linear/workspace-types'
import { buildLinearListIssueFilter } from './issue-list-filter'
import { mapLinearIssueSummaryFields } from './linear-issue-summary-fields'
import {
  ALL_ISSUES_QUERY,
  VIEWER_ASSIGNED_ISSUES_QUERY,
  VIEWER_CREATED_ISSUES_QUERY,
  type LinearIssueConnectionLoader,
  type LinearIssueConnectionResponse,
  type LinearIssueListOptions,
  type LinearIssueNode,
  type LinearRawVariables
} from './linear-issue-query-documents'
import type { LinearClientForWorkspace } from '../accounts/linear-account-client'
import type { LinearListFilter } from './linear-issue-listing'

export function sortAndLimitIssues(issues: LinearIssue[], limit: number): LinearIssue[] {
  return sortByUpdatedAtDescending(issues).slice(0, limit)
}

export function sortLimitAndDescribeIssues(
  issues: LinearIssue[],
  limit: number
): { items: LinearIssue[]; clipped: boolean } {
  const sorted = sortByUpdatedAtDescending(issues)
  return {
    items: sorted.slice(0, limit),
    clipped: sorted.length > limit
  }
}

export function mapRawIssueForWorkspace(
  entry: LinearClientForWorkspace,
  issue: LinearIssueNode
): LinearIssue {
  const labelNodes = issue.labels?.nodes ?? []
  return {
    ...mapLinearIssueSummaryFields(issue),
    project: issue.project
      ? {
          id: issue.project.id,
          name: issue.project.name,
          url: issue.project.url ?? undefined,
          color: issue.project.color ?? undefined
        }
      : undefined,
    labels: labelNodes.map((label) => label.name),
    // Full-replace writes need all label IDs, even when display nodes are paginated.
    labelIds: issue.labelIds ?? labelNodes.map((label) => label.id),
    assignee: issue.assignee
      ? {
          id: issue.assignee.id,
          displayName: issue.assignee.displayName,
          avatarUrl: issue.assignee.avatarUrl ?? undefined
        }
      : undefined,
    estimate: issue.estimate ?? null,
    priority: issue.priority,
    dueDate: issue.dueDate ?? null,
    updatedAt: issue.updatedAt,
    workspaceId: entry.workspace.id,
    workspaceName: entry.workspace.organizationName
  }
}

export function getOldestIssueTime(issues: LinearIssue[]): number {
  const oldestIssue = issues.at(-1)
  return oldestIssue ? new Date(oldestIssue.updatedAt).getTime() : Number.POSITIVE_INFINITY
}

export function getListIssueConnectionLoader(
  entry: LinearClientForWorkspace,
  filter: LinearListFilter,
  options?: LinearIssueListOptions
): LinearIssueConnectionLoader {
  const orderBy = 'updatedAt'
  const variables = { orderBy, detail: options?.summaryOnly !== true }
  // Filter before pagination so hasMore describes matching issues.
  const filterInput = buildLinearListIssueFilter({
    filter,
    teamId: options?.teamId,
    attributeFilter: options?.attributeFilter
  })

  if (filter === 'assigned' || filter === 'created' || filter === 'completed') {
    const query = filter === 'created' ? VIEWER_CREATED_ISSUES_QUERY : VIEWER_ASSIGNED_ISSUES_QUERY
    return async (page) => {
      const result = await entry.client.client.rawRequest<
        LinearIssueConnectionResponse,
        LinearRawVariables
      >(query, { ...variables, ...page, filter: filterInput })
      return filter === 'created'
        ? result.data?.viewer?.createdIssues
        : result.data?.viewer?.assignedIssues
    }
  }

  return async (page) => {
    const result = await entry.client.client.rawRequest<
      LinearIssueConnectionResponse,
      LinearRawVariables
    >(ALL_ISSUES_QUERY, { ...variables, ...page, filter: filterInput })
    return result.data?.issues
  }
}

export function shouldThrowAuthError(
  selection: LinearWorkspaceSelection | null | undefined
): boolean {
  return selection !== 'all'
}
