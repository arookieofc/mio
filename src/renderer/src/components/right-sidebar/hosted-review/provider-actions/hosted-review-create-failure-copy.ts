import type {
  CreateHostedReviewFailureReason,
  CreateHostedReviewResult,
  CreateStackedHostedReviewResult,
  HostedReviewProvider
} from '../../../../../../shared/source-control/hosted-review/hosted-review-contracts'
import { translate } from '@/i18n/i18n'
import type { Translate } from '@/i18n/use-translate'
import {
  isStackedReviewFailureReason,
  type StackedReviewFailureReason
} from '../../../../../../shared/source-control/hosted-review/stacked-hosted-review-failure-copy'
import { stackedFailureMessage } from './stacked-review-create-failure-copy'
import { authRequiredDetail } from './hosted-review-sign-in-copy'
import {
  localizedHostedReviewCopy,
  resolveSupportedHostedReviewCopyProvider,
  type LocalizedHostedReviewCopy,
  type SupportedHostedReviewCopyProvider
} from '@/i18n/hosted-review-localized-copy'

type FailedCreateResult =
  | Extract<CreateHostedReviewResult, { ok: false }>
  | Extract<CreateStackedHostedReviewResult, { ok: false }>

/** `detail` follows "Create PR failed:"; `message` stands alone. */
type CreateFailureCopy = { kind: 'detail' | 'message'; text: string }

type DirectCreateFailureReason = Exclude<
  CreateHostedReviewFailureReason,
  StackedReviewFailureReason | 'auth_required' | 'base_not_on_remote'
>

const CREATE_FAILURE_COPY: Record<DirectCreateFailureReason, string> = {
  dirty: 'commit or discard local changes before creating a {{reviewLabel}}.',
  detached_head: 'switch to a branch before creating a {{reviewLabel}}.',
  default_branch: 'choose a feature branch before creating a {{reviewLabel}}.',
  no_upstream: 'publish this branch before creating a {{reviewLabel}}.',
  needs_push: 'push this branch before creating a {{reviewLabel}}.',
  needs_sync: 'sync this branch before creating a {{reviewLabel}}.',
  fork_head_unsupported: 'refresh source control status and try again.',
  branch_changed: 'switch back to the selected branch before creating a {{reviewLabel}}.',
  branch_status_unverified: 'could not verify branch status. Refresh source control and try again.',
  review_lookup_unavailable:
    'Mio could not confirm whether this branch already has a {{reviewLabel}}. Retry once the {{providerName}} lookup succeeds.',
  same_base_branch: 'choose a different base branch before creating a {{reviewLabel}}.',
  base_head_title_required: 'base branch, head branch, and title are required.',
  rejected:
    '{{providerName}} rejected the {{reviewLabel}}. Check the base branch and branch state, then try again.',
  repository_not_found:
    '{{providerName}} could not find the repository. Check that the credential has write access to it.',
  create_failed: '{{providerName}} could not create the {{reviewLabel}}. Try again in a moment.',
  unsupported_provider: 'Creating a {{reviewLabel}} requires a remote hosted on {{providerName}}.',
  provider_not_supported: 'Creating reviews for this provider is not supported yet.',
  existing_review: 'A {{reviewLabel}} already exists for this branch.',
  creation_unconfirmed:
    '{{shortLabel}} creation may have completed. Refreshing branch review state...'
}

const MESSAGE_REASONS: ReadonlySet<DirectCreateFailureReason> = new Set([
  'unsupported_provider',
  'provider_not_supported',
  'existing_review',
  'creation_unconfirmed'
])

// Returns undefined for a reason from a newer host that this build does not know.
function createFailureCopy(
  reason: CreateHostedReviewFailureReason,
  provider: SupportedHostedReviewCopyProvider,
  copy: LocalizedHostedReviewCopy,
  base: string | undefined,
  head?: string,
  t: Translate = translate
): CreateFailureCopy | undefined {
  if (isStackedReviewFailureReason(reason)) {
    const text = stackedFailureMessage(reason, base, head, t)
    return text === undefined ? undefined : { kind: 'message', text }
  }
  if (reason === 'auth_required') {
    return { kind: 'detail', text: authRequiredDetail(provider, copy, t) }
  }
  if (reason === 'base_not_on_remote') {
    const text = base
      ? t(
          'sourceControl.createReviewFailure.namedBaseNotOnRemote',
          'the base branch "{{base}}" hasn\'t been pushed to the remote. Choose a pushed base or push it first.',
          { base }
        )
      : t(
          'sourceControl.createReviewFailure.baseNotOnRemote',
          "the base branch hasn't been pushed to the remote. Choose a pushed base or push it first."
        )
    return { kind: 'detail', text }
  }
  const vars = {
    reviewLabel: copy.reviewLabel,
    shortLabel: copy.shortLabel,
    providerName: copy.providerName
  }
  const fallback = CREATE_FAILURE_COPY[reason]
  const key =
    reason === 'fork_head_unsupported'
      ? 'refreshStatus'
      : reason.replace(/_([a-z])/g, (_match, letter: string) => letter.toUpperCase())
  const text = fallback.includes('{{')
    ? t(`sourceControl.createReviewFailure.${key}`, fallback, vars)
    : t(`sourceControl.createReviewFailure.${key}`, fallback)
  return { kind: MESSAGE_REASONS.has(reason) ? 'message' : 'detail', text }
}

function failureCopyFor(
  reason: CreateHostedReviewFailureReason,
  provider: HostedReviewProvider,
  base?: string,
  head?: string,
  t?: Translate
): { copy: CreateFailureCopy; shortLabel: string } | null {
  const supported = resolveSupportedHostedReviewCopyProvider(provider)
  const labels = localizedHostedReviewCopy(supported, t)
  const copy = createFailureCopy(reason, supported, labels, base, head, t)
  return copy ? { copy, shortLabel: labels.shortLabel } : null
}

/** The sentence for an Mio-authored create failure in the UI language, or null for an unknown reason. */
export function hostedReviewCreateFailureMessage(
  reason: CreateHostedReviewFailureReason,
  provider: HostedReviewProvider,
  base?: string,
  head?: string,
  t: Translate = translate
): string | null {
  const resolved = failureCopyFor(reason, provider, base, head, t)
  if (!resolved) {
    return null
  }
  if (resolved.copy.kind === 'message') {
    return resolved.copy.text
  }
  return t(
    'sourceControl.createReviewFailure.withDetail',
    'Create {{shortLabel}} failed: {{detail}}',
    { shortLabel: resolved.shortLabel, detail: resolved.copy.text }
  )
}

function failedHead(result: FailedCreateResult): string | undefined {
  return 'head' in result ? result.head : undefined
}

// Hosts that send no reason only have the English sentence to strip.
const ENGLISH_CREATE_FAILED_PREFIX = /^Create (?:PR|MR) failed:\s*/i

/** A failed create result in the UI language; hosts that send no reason keep their English `error`. */
export function localizedCreateFailure(
  result: FailedCreateResult,
  provider: HostedReviewProvider
): string {
  return (
    (result.reason
      ? hostedReviewCreateFailureMessage(result.reason, provider, result.base, failedHead(result))
      : null) ?? result.error
  )
}

/** Like localizedCreateFailure, without the "Create PR failed:" lead-in. */
export function localizedCreateFailureDetail(
  result: FailedCreateResult,
  provider: HostedReviewProvider
): string {
  return (
    (result.reason
      ? failureCopyFor(result.reason, provider, result.base, failedHead(result))?.copy.text
      : null) ?? result.error.replace(ENGLISH_CREATE_FAILED_PREFIX, '')
  )
}

export function localizedCreateException(error: unknown, reviewLabel: string): string {
  return error instanceof Error
    ? error.message
    : translate(
        'auto.components.right.sidebar.SourceControl.e2b7a1c0d9f4',
        'Failed to create {{value0}}',
        { value0: reviewLabel }
      )
}
