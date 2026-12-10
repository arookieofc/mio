import type { NotificationDispatchRequest } from './notification-settings-types'

type NotificationTranslator = (key: string, fallback: string) => string

const GITLAB_TODO_TITLE_CONTEXT_MAX_LENGTH = 80
const GITLAB_TODO_BODY_PREVIEW_MAX_LENGTH = 180

function formatGitLabTodoActionLabel(
  actionName: string | undefined,
  translate: NotificationTranslator
): string {
  if (!actionName) {
    return translate('notifications.gitlabTodo.action.default', 'New to-do')
  }
  switch (actionName) {
    case 'review_requested':
      return translate('notifications.gitlabTodo.action.reviewRequested', 'Review requested')
    case 'mentioned':
      return translate('notifications.gitlabTodo.action.mentioned', 'Mentioned')
    case 'assigned':
      return translate('notifications.gitlabTodo.action.assigned', 'Assigned')
    case 'directly_addressed':
      return translate('notifications.gitlabTodo.action.directlyAddressed', 'Directly addressed')
    case 'build_failed':
      return translate('notifications.gitlabTodo.action.buildFailed', 'Build failed')
    case 'approval_required':
      return translate('notifications.gitlabTodo.action.approvalRequired', 'Approval required')
    case 'unmergeable':
      return translate('notifications.gitlabTodo.action.unmergeable', 'Unmergeable')
    case 'merge_train_removed':
      return translate(
        'notifications.gitlabTodo.action.mergeTrainRemoved',
        'Removed from merge train'
      )
    case 'marked':
      return translate('notifications.gitlabTodo.action.marked', 'Added to-do')
    default:
      return translate('notifications.gitlabTodo.action.default', 'New to-do')
  }
}

export function buildGitLabTodoNotificationOptions(
  args: NotificationDispatchRequest,
  translate: NotificationTranslator,
  fillPlaceholders: (template: string, values: Record<string, string>) => string,
  normalizeText: (value: string | null | undefined, maxLength: number) => string
): { title: string; body: string } {
  const count = args.gitlabTodoCount ?? 1
  const project = normalizeText(args.gitlabTodoProjectPath, GITLAB_TODO_TITLE_CONTEXT_MAX_LENGTH)
  const itemTitle = normalizeText(
    args.gitlabTodoTitle || args.gitlabTodoBody,
    GITLAB_TODO_BODY_PREVIEW_MAX_LENGTH
  )
  const bodySummary =
    project && itemTitle
      ? normalizeText(`${project} · ${itemTitle}`, GITLAB_TODO_BODY_PREVIEW_MAX_LENGTH)
      : itemTitle ||
        project ||
        translate(
          'notifications.gitlabTodo.fallbackBody',
          'Open Tasks to review your GitLab to-dos.'
        )

  if (count > 1) {
    return {
      title: fillPlaceholders(
        translate('notifications.gitlabTodo.batchTitle', '{{count}} new GitLab to-dos'),
        { count: String(count) }
      ),
      body: bodySummary
    }
  }

  return {
    title: fillPlaceholders(
      translate('notifications.gitlabTodo.singleTitle', 'GitLab · {{action}}'),
      { action: formatGitLabTodoActionLabel(args.gitlabTodoActionName, translate) }
    ),
    body: bodySummary
  }
}
