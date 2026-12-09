import type { WorktreeMeta } from '../meta-types'

export type WorktreeCreationLinks = Partial<
  Pick<
    WorktreeMeta,
    | 'linkedIssue'
    | 'linkedPR'
    | 'linkedLinearIssue'
    | 'linkedLinearIssueWorkspaceId'
    | 'linkedLinearIssueOrganizationUrlKey'
    | 'linkedGitLabIssue'
    | 'linkedGitLabMR'
    | 'linkedBitbucketPR'
    | 'linkedAzureDevOpsPR'
    | 'linkedGiteaPR'
    | 'linkedWorkItem'
    | 'linkedItems'
    | 'linkedTaskSourceContext'
  >
>

export function worktreeCreationLinks(input: WorktreeCreationLinks): WorktreeCreationLinks {
  return {
    ...(input.linkedIssue !== undefined ? { linkedIssue: input.linkedIssue } : {}),
    ...(input.linkedPR !== undefined ? { linkedPR: input.linkedPR } : {}),
    ...(input.linkedLinearIssue !== undefined
      ? { linkedLinearIssue: input.linkedLinearIssue }
      : {}),
    ...(input.linkedLinearIssueWorkspaceId !== undefined
      ? { linkedLinearIssueWorkspaceId: input.linkedLinearIssueWorkspaceId }
      : {}),
    ...(input.linkedLinearIssueOrganizationUrlKey !== undefined
      ? { linkedLinearIssueOrganizationUrlKey: input.linkedLinearIssueOrganizationUrlKey }
      : {}),
    ...(input.linkedGitLabIssue !== undefined
      ? { linkedGitLabIssue: input.linkedGitLabIssue }
      : {}),
    ...(input.linkedGitLabMR !== undefined ? { linkedGitLabMR: input.linkedGitLabMR } : {}),
    ...(input.linkedBitbucketPR !== undefined
      ? { linkedBitbucketPR: input.linkedBitbucketPR }
      : {}),
    ...(input.linkedAzureDevOpsPR !== undefined
      ? { linkedAzureDevOpsPR: input.linkedAzureDevOpsPR }
      : {}),
    ...(input.linkedGiteaPR !== undefined ? { linkedGiteaPR: input.linkedGiteaPR } : {}),
    ...(input.linkedWorkItem !== undefined ? { linkedWorkItem: input.linkedWorkItem } : {}),
    ...(input.linkedItems !== undefined ? { linkedItems: input.linkedItems } : {}),
    ...(input.linkedTaskSourceContext !== undefined
      ? { linkedTaskSourceContext: input.linkedTaskSourceContext }
      : {})
  }
}
