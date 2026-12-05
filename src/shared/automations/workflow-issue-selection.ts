import type { Automation } from './automation-definition'
import type { GitHubWorkflowIssue } from './github-workflow-gate'

export function workflowAcceptsIssue(automation: Automation, issue: GitHubWorkflowIssue): boolean {
  return Boolean(
    automation.bot &&
    automation.pipeline?.nodes.some((node) => node.githubGate) &&
    automation.on?.some(
      (trigger) =>
        trigger.source === 'github' &&
        trigger.in?.some((repo) => repo.toLowerCase() === issue.repository) &&
        (!trigger.subject ||
          trigger.subject.toLowerCase() === `${issue.repository}#${issue.number}`)
    )
  )
}

export function githubWorkflowIssueUrl({ repository, number }: GitHubWorkflowIssue): string {
  return `https://github.com/${repository}/issues/${number}`
}
