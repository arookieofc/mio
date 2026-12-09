import type {
  CreateHostedReviewInput,
  CreateHostedReviewResult
} from '../../shared/source-control/hosted-review/hosted-review-contracts'
import {
  normalizeHostedReviewBaseRef,
  normalizeHostedReviewHeadRef
} from '../../shared/source-control/hosted-review/hosted-review-refs'

export function unsupportedHostedReviewProvider(): CreateHostedReviewResult {
  return {
    ok: false,
    code: 'unsupported_provider',
    error: 'Creating reviews for this provider is not supported yet.',
    reason: 'provider_not_supported'
  }
}

export function missingHostedPullRequestRemote(remote: string): CreateHostedReviewResult {
  return {
    ok: false,
    code: 'unsupported_provider',
    error: `Creating pull requests requires ${remote} remote.`,
    reason: 'unsupported_provider'
  }
}

export function validateHostedPullRequestInput(
  input: CreateHostedReviewInput
):
  | { ok: true; base: string; head: string; title: string }
  | Extract<CreateHostedReviewResult, { ok: false }> {
  const base = normalizeHostedReviewBaseRef(input.base)
  const head = input.head ? normalizeHostedReviewHeadRef(input.head) : ''
  const title = input.title.trim()
  if (!base || !head || !title) {
    return {
      ok: false,
      code: 'validation',
      error: 'Create PR failed: base branch, head branch, and title are required.',
      reason: 'base_head_title_required'
    }
  }
  if (head.toLowerCase() === base.toLowerCase()) {
    return {
      ok: false,
      code: 'validation',
      error: 'Create PR failed: choose a different base branch before creating a pull request.',
      reason: 'same_base_branch'
    }
  }
  return { ok: true, base, head, title }
}
