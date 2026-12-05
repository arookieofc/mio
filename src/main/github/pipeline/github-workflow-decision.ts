import type {
  GitHubWorkflowCheck,
  GitHubWorkflowEvidence,
  GitHubWorkflowGate
} from '../../../shared/automations/github-workflow-gate'
import type { GitHubWorkflowPR } from './github-workflow-pr'

export type GitHubWorkflowDecision = {
  route: { next: string[] } | { hold: string }
  evidence: GitHubWorkflowEvidence
}

function checkState(status: string, conclusion: string | null): GitHubWorkflowCheck['state'] {
  if (
    status !== 'COMPLETED' ||
    conclusion === null ||
    conclusion === 'PENDING' ||
    conclusion === 'EXPECTED'
  ) {
    return 'pending'
  }
  return conclusion === 'SUCCESS' ? 'passed' : 'failed'
}

function httpsUrl(url: string | null): string | undefined {
  if (!url) {
    return undefined
  }
  const parsed = URL.parse(url)
  return parsed?.protocol === 'https:' && !parsed.username && !parsed.password
    ? parsed.href
    : undefined
}

function checkEvidence(
  pr: GitHubWorkflowPR,
  gate: Extract<GitHubWorkflowGate, { kind: 'checks' }>
): GitHubWorkflowCheck[] {
  const head = pr.commits.nodes[0]?.commit
  const contexts = head?.statusCheckRollup?.contexts
  if (!head || head.oid !== pr.headRefOid || contexts?.pageInfo.hasNextPage) {
    throw new Error(
      'GitHub did not return a complete set of checks for the current head. Try again.'
    )
  }
  const checks = (contexts?.nodes ?? []).map((item) =>
    item.__typename === 'CheckRun'
      ? {
          name: item.name,
          state: checkState(item.status, item.conclusion),
          url: httpsUrl(item.detailsUrl),
          required: item.isRequired
        }
      : {
          name: item.context,
          state: checkState('COMPLETED', item.state),
          url: httpsUrl(item.targetUrl),
          required: item.isRequired
        }
  )
  const mandatory = new Set([
    ...gate.required,
    ...checks.filter((check) => check.required).map((check) => check.name)
  ])
  const priority = { passed: 0, pending: 1, failed: 2 }
  const reported = new Map<string, GitHubWorkflowCheck>()
  for (const { required: _required, ...check } of checks) {
    const previous = reported.get(check.name)
    if (
      mandatory.has(check.name) &&
      (!previous || priority[check.state] > priority[previous.state])
    ) {
      reported.set(check.name, check)
    }
  }
  return [...mandatory].map((name) => reported.get(name) ?? { name, state: 'pending' })
}

export function decideGitHubWorkflowRoute(
  gate: GitHubWorkflowGate,
  pr: GitHubWorkflowPR,
  observedAt: number,
  approved?: GitHubWorkflowEvidence
): GitHubWorkflowDecision {
  const metadata = {
    number: pr.number,
    base: pr.baseRefName,
    headSha: pr.headRefOid,
    url: pr.url,
    observedAt
  }
  if (gate.kind === 'checks') {
    if (pr.state !== 'OPEN' || pr.baseRefName !== gate.base) {
      throw new Error(`Use an open pull request targeting ${gate.base}.`)
    }
    const checks = checkEvidence(pr, gate)
    if (checks.some((check) => check.state === 'failed')) {
      return {
        route: { next: [gate.failed] },
        evidence: { ...metadata, kind: 'checks', state: 'failed', checks }
      }
    }
    if (pr.isDraft || checks.some((check) => check.state === 'pending')) {
      return {
        route: {
          hold: pr.isDraft
            ? 'Mark the pull request ready for review.'
            : 'Waiting for required checks on the current pull request head.'
        },
        evidence: {
          ...metadata,
          kind: 'checks',
          state: 'pending',
          checks,
          waitingFor: pr.isDraft ? 'draft' : 'checks'
        }
      }
    }
    return {
      route: { next: [gate.passed] },
      evidence: { ...metadata, kind: 'checks', state: 'passed', checks }
    }
  }
  if (approved?.kind !== 'checks' || approved.state !== 'passed' || approved.number !== pr.number) {
    throw new Error('This visit needs passing checks from its parent visit.')
  }
  if (approved.headSha !== pr.headRefOid || approved.base !== pr.baseRefName) {
    if (pr.state !== 'OPEN') {
      throw new Error('The pull request closed on a head or base different from the one checked.')
    }
    return {
      route: { next: [gate.changed] },
      evidence: { ...metadata, kind: 'merge', state: 'changed' }
    }
  }
  if (pr.state === 'MERGED' && pr.mergeCommit) {
    return {
      route: { next: [gate.merged] },
      evidence: { ...metadata, kind: 'merge', state: 'merged', mergeSha: pr.mergeCommit.oid }
    }
  }
  if (pr.state === 'CLOSED') {
    throw new Error('The pull request was closed without merging.')
  }
  return {
    route: { hold: 'Waiting for a human to review and merge this pull request.' },
    evidence: { ...metadata, kind: 'merge', state: 'pending' }
  }
}
