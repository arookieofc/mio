import { githubBodyImageUrls, githubBodyMediaHeaders } from '../attachments/body-image-urls'
import { validateRepoNumberArgs } from './project-argument-validation'
import { projectGhExecOptions } from './project-host-execution'
import { runRest } from './project-rest'
import type { PRComment } from '../../../shared/github/comments/comment-types'
import type {
  GitHubProjectCommentMutationResult,
  GitHubProjectMutationResult
} from '../../../shared/github/projects/project-result-types'
import type {
  AddIssueCommentBySlugArgs,
  DeleteIssueCommentBySlugArgs,
  UpdateIssueCommentBySlugArgs
} from '../../../shared/github/projects/project-request-types'

type RawIssueCommentResponse = {
  id?: number
  user?: { login?: string; avatar_url?: string; type?: string } | null
  body?: string
  body_html?: string | null
  created_at?: string
  html_url?: string
}

async function mapIssueComment(
  data: RawIssueCommentResponse,
  fallbackBody: string
): Promise<PRComment> {
  return {
    id: data.id ?? Date.now(),
    author: data.user?.login ?? 'You',
    authorAvatarUrl: data.user?.avatar_url ?? '',
    body: data.body ?? fallbackBody,
    bodyImageUrls: await githubBodyImageUrls(data.body ?? fallbackBody, data.body_html),
    createdAt: data.created_at ?? new Date().toISOString(),
    url: data.html_url ?? '',
    isBot: data.user?.type === 'Bot'
  }
}

export async function addIssueCommentBySlug(
  args: AddIssueCommentBySlugArgs
): Promise<GitHubProjectCommentMutationResult> {
  const validation = validateRepoNumberArgs(args, 'number')
  if (!validation.ok) {
    return validation
  }
  if (typeof args.body !== 'string' || !args.body.trim()) {
    return {
      ok: false,
      error: {
        type: 'validation_error',
        message: 'Comment body required.',
        reason: 'comment_body_required'
      }
    }
  }
  const result = await runRest<RawIssueCommentResponse>(
    [
      '-X',
      'POST',
      ...githubBodyMediaHeaders(args.body),
      `repos/${args.owner}/${args.repo}/issues/${args.number}/comments`,
      '--raw-field',
      `body=${args.body}`
    ],
    undefined,
    'core',
    projectGhExecOptions(args.host)
  )
  return result.ok
    ? { ok: true, comment: await mapIssueComment(result.data, args.body) }
    : { ok: false, error: result.error }
}

export async function updateIssueCommentBySlug(
  args: UpdateIssueCommentBySlugArgs
): Promise<GitHubProjectMutationResult> {
  const validation = validateRepoNumberArgs(args, 'commentId')
  if (!validation.ok) {
    return validation
  }
  if (typeof args.body !== 'string' || !args.body.trim()) {
    return {
      ok: false,
      error: {
        type: 'validation_error',
        message: 'Comment body required.',
        reason: 'comment_body_required'
      }
    }
  }
  const result = await runRest<unknown>(
    [
      '-X',
      'PATCH',
      `repos/${args.owner}/${args.repo}/issues/comments/${args.commentId}`,
      '--raw-field',
      `body=${args.body}`
    ],
    undefined,
    'core',
    projectGhExecOptions(args.host)
  )
  return result.ok ? { ok: true } : { ok: false, error: result.error }
}

export async function deleteIssueCommentBySlug(
  args: DeleteIssueCommentBySlugArgs
): Promise<GitHubProjectMutationResult> {
  const validation = validateRepoNumberArgs(args, 'commentId')
  if (!validation.ok) {
    return validation
  }
  const result = await runRest<unknown>(
    ['-X', 'DELETE', `repos/${args.owner}/${args.repo}/issues/comments/${args.commentId}`],
    undefined,
    'core',
    { expectEmpty: true, ...projectGhExecOptions(args.host) }
  )
  return result.ok ? { ok: true } : { ok: false, error: result.error }
}
