import type { CreateHostedReviewResult } from '../../shared/source-control/hosted-review/hosted-review-contracts'
import { HostedReviewApiRequestError } from './hosted-review-api-request'

type HostedReviewRef = { number: number; url: string }
type FindExisting = () => Promise<HostedReviewRef | null>
type ReviewKind = 'pull-request' | 'merge-request'

const copyFor = (kind: ReviewKind) =>
  kind === 'merge-request'
    ? {
        unconfirmed: 'MR creation may have completed. Refreshing branch review state...',
        alreadyExists: 'A merge request already exists for this branch.'
      }
    : {
        unconfirmed: 'PR creation may have completed. Refreshing branch review state...',
        alreadyExists: 'A pull request already exists for this branch.'
      }

export function hostedReviewUnconfirmed(kind: ReviewKind): CreateHostedReviewResult {
  return {
    ok: false,
    code: 'unknown_completion',
    error: copyFor(kind).unconfirmed,
    reason: 'creation_unconfirmed'
  }
}

export function hostedReviewAlreadyExists(
  kind: ReviewKind,
  existingReview?: HostedReviewRef
): CreateHostedReviewResult {
  return {
    ok: false,
    code: 'already_exists',
    error: copyFor(kind).alreadyExists,
    reason: 'existing_review',
    ...(existingReview ? { existingReview } : {})
  }
}

export function classifyHostedPullRequestCreationError(
  error: unknown,
  options: {
    provider: string
    tokenEnvironmentVariable: string
    existingReviewMarker: string
  }
): CreateHostedReviewResult {
  const message = error instanceof Error ? error.message : String(error)
  if (message) {
    console.warn(`create${options.provider.replaceAll(' ', '')}PullRequest failed:`, message)
  }
  const lower = message.toLowerCase()
  const status = error instanceof HostedReviewApiRequestError ? error.status : null
  if (
    status === 401 ||
    status === 403 ||
    lower.includes('unauthorized') ||
    lower.includes('forbidden') ||
    lower.includes('authentication')
  ) {
    return {
      ok: false,
      code: 'auth_required',
      error: `Create PR failed: ${options.provider} is not authenticated. Next step: set ${options.tokenEnvironmentVariable} in this environment.`,
      reason: 'auth_required'
    }
  }
  if (
    status === 409 ||
    lower.includes('already exists') ||
    lower.includes(options.existingReviewMarker)
  ) {
    return hostedReviewAlreadyExists('pull-request')
  }
  if (error instanceof HostedReviewApiRequestError && error.unconfirmed) {
    return hostedReviewUnconfirmed('pull-request')
  }
  if (status === 400 || status === 422 || lower.includes('validation')) {
    return {
      ok: false,
      code: 'validation',
      error: `Create PR failed: ${options.provider} rejected the pull request. Check the base branch and branch state, then try again.`,
      reason: 'rejected'
    }
  }
  return {
    ok: false,
    code: 'unknown',
    error: `Create PR failed: ${options.provider} could not create the pull request. Try again in a moment.`,
    reason: 'create_failed'
  }
}

export async function settleHostedReviewCreation(
  created: HostedReviewRef | null,
  findExisting: FindExisting,
  kind: ReviewKind = 'pull-request'
): Promise<CreateHostedReviewResult> {
  if (created) {
    return { ok: true, ...created }
  }
  const found = await findExisting().catch(() => null)
  return found ? { ok: true, ...found } : hostedReviewUnconfirmed(kind)
}

export async function settleHostedReviewCreationError(
  classified: CreateHostedReviewResult,
  findExisting: FindExisting,
  kind: ReviewKind = 'pull-request'
): Promise<CreateHostedReviewResult> {
  if (
    !classified.ok &&
    (classified.code === 'already_exists' || classified.code === 'unknown_completion')
  ) {
    const existing = await findExisting().catch(() => null)
    if (existing) {
      return hostedReviewAlreadyExists(kind, existing)
    }
  }
  return classified
}

export async function createAndSettleHostedPullRequest(
  create: () => Promise<HostedReviewRef | null>,
  findExisting: FindExisting,
  classify: (error: unknown) => CreateHostedReviewResult
): Promise<CreateHostedReviewResult> {
  try {
    return await settleHostedReviewCreation(await create(), findExisting)
  } catch (error) {
    return settleHostedReviewCreationError(classify(error), findExisting)
  }
}
