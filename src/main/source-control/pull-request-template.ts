import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import type { HostedReviewProvider } from '../../shared/source-control/hosted-review/hosted-review-contracts'

const GITHUB_TEMPLATE_CANDIDATES = [
  '.github/pull_request_template.md',
  '.github/PULL_REQUEST_TEMPLATE.md'
]

const ROOT_PULL_REQUEST_TEMPLATE_CANDIDATES = [
  'pull_request_template.md',
  'PULL_REQUEST_TEMPLATE.md',
  'docs/pull_request_template.md',
  'docs/PULL_REQUEST_TEMPLATE.md'
]

const GITHUB_PULL_REQUEST_TEMPLATE_CANDIDATES = [
  ...GITHUB_TEMPLATE_CANDIDATES,
  ...ROOT_PULL_REQUEST_TEMPLATE_CANDIDATES
]

const HOSTED_PULL_REQUEST_TEMPLATE_CANDIDATES = [
  ...GITHUB_TEMPLATE_CANDIDATES,
  '.azuredevops/pull_request_template.md',
  '.azuredevops/PULL_REQUEST_TEMPLATE.md',
  '.gitea/pull_request_template.md',
  '.gitea/PULL_REQUEST_TEMPLATE.md',
  ...ROOT_PULL_REQUEST_TEMPLATE_CANDIDATES
]

const MERGE_REQUEST_TEMPLATE_CANDIDATES = [
  '.gitlab/merge_request_templates/Default.md',
  '.gitlab/merge_request_templates/default.md',
  '.gitlab/merge_request_template.md',
  '.gitlab/MERGE_REQUEST_TEMPLATE.md'
]

function getTemplateCandidates(
  provider: HostedReviewProvider | null | undefined,
  forGeneration: boolean
): readonly string[] {
  if (provider === 'gitlab') {
    return forGeneration
      ? [...MERGE_REQUEST_TEMPLATE_CANDIDATES, ...HOSTED_PULL_REQUEST_TEMPLATE_CANDIDATES]
      : MERGE_REQUEST_TEMPLATE_CANDIDATES
  }
  return provider === 'github' && !forGeneration
    ? GITHUB_PULL_REQUEST_TEMPLATE_CANDIDATES
    : HOSTED_PULL_REQUEST_TEMPLATE_CANDIDATES
}

export async function resolveHostedReviewBody(
  input: { body?: string | null; provider?: HostedReviewProvider | null; useTemplate?: boolean },
  repoPath: string,
  {
    connectionId,
    forGeneration = false
  }: { connectionId?: string | null; forGeneration?: boolean } = {}
): Promise<string> {
  const body = input.body ?? ''
  if (!input.useTemplate || body.trim()) {
    return body
  }
  if (connectionId) {
    return ''
  }
  for (const relativeCandidate of getTemplateCandidates(input.provider, forGeneration)) {
    try {
      return await readFile(join(repoPath, relativeCandidate), 'utf8')
    } catch {
      // Try the next conventional hosted-review template path.
    }
  }
  return ''
}
