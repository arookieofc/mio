export const TASK_PROVIDER_FAILURE_COPY = {
  'linear.issuesLoadFailed': 'Failed to load Linear issues.',
  'linear.notConnected': 'Not connected to Linear',
  'linear.createFailed': 'Linear create failed',
  'linear.createdButUnavailable': 'Issue was created but could not be retrieved',
  'linear.updateFailed': 'Linear update failed',
  'linear.commentFailed': 'Failed to create comment',
  'linear.projectCreateFailed': 'Linear project create failed',
  'linear.noApiKey': 'No API key stored.',
  'linear.workspaceAuthExpired': 'Linear authentication expired for this workspace.',
  'linear.projectNameRequired': 'Project name is required',
  'linear.projectIdRequired': 'Project ID is required',
  'linear.projectNotFound': 'Project was not found',
  'linear.viewIdRequired': 'Custom view ID is required',
  'linear.viewHasNoIssues': 'Custom view does not contain issues',
  'linear.viewHasNoProjects': 'Custom view does not contain projects',
  'jira.notConnected': 'Not connected to Jira.',
  'jira.titleRequired': 'Title is required.',
  'jira.labelsConflict': 'Pass labels or labelOperations, not both.',
  'jira.createFailed': 'Failed to create issue.',
  'jira.updateFailed': 'Failed to update issue.',
  'jira.commentFailed': 'Failed to add comment.',
  'jira.credentialsRequired': 'Site URL, email, and API token are required.',
  'jira.projectRequired': 'Project is required.',
  'jira.issueTypeRequired': 'Issue type is required.',
  'jira.issueKeyRequired': 'Issue key is required.',
  'jira.updatesRequired': 'Updates object is required.',
  'jira.commentBodyRequired': 'Comment body is required.',
  'jira.invalidSiteUrl': 'Enter a valid Jira site URL.',
  'jira.passwordRequired': 'Password is required.',
  'jira.personalTokenRequired': 'Personal access token is required.',
  'jira.apiTokenRequired': 'API token is required.',
  'jira.connectionFailed': 'Connection failed.',
  'jira.invalidSiteIdentity': 'Enter an HTTP or HTTPS Jira site URL without credentials.',
  'jira.missingProjectIdentity': 'Jira returned a project without an ID or key.',
  'jira.invalidIssuePage': 'Jira returned an invalid issue page.',
  'jira.incompleteIssuePage': 'Jira returned an incomplete issue page.',
  'jira.repeatedIssueToken': 'Jira returned an invalid or repeated issue page token.',
  'jira.issueSearchLimit':
    'Jira issue search exceeded the page limit. Select a project with JQL instead.',
  'jira.invalidProjectPage': 'Jira returned an invalid project page.',
  'jira.incompleteProjectPage': 'Jira returned an incomplete project page.',
  'jira.projectListLimit':
    'Jira project list exceeded the page limit. Select a project with JQL instead.',
  'jira.invalidCloudId': 'The site did not report a valid Atlassian cloud ID.'
}

export type TaskProviderErrorCode = keyof typeof TASK_PROVIDER_FAILURE_COPY

export function taskProviderFailure(
  errorCode: TaskProviderErrorCode,
  error: string
): { ok: false; error: string; errorCode: TaskProviderErrorCode } {
  return { ok: false, error, errorCode }
}
