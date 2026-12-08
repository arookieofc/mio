import type { LinearIssueNode } from '../collections/linear-collection-nodes'

export function mapLinearIssueSummaryFields(issue: LinearIssueNode) {
  return {
    id: issue.id,
    identifier: issue.identifier,
    title: issue.title,
    branchName: issue.branchName ?? undefined,
    description: issue.description ?? undefined,
    url: issue.url,
    state: {
      name: issue.state?.name ?? '',
      type: issue.state?.type ?? '',
      color: issue.state?.color ?? ''
    },
    team: {
      id: issue.team?.id ?? '',
      name: issue.team?.name ?? '',
      key: issue.team?.key ?? ''
    }
  }
}
