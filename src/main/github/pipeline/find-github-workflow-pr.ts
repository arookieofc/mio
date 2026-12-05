import * as z from 'zod'
import { lazyZodSchema } from '../../../shared/schema/lazy-zod-schema'
import type { GitHubWorkflowIssue } from '../../../shared/automations/github-workflow-gate'
import { ghExecFileAsync } from '../../git/command-runner/hosted-cli/gh-exec-file'

const query = `query($owner: String!, $repo: String!, $issue: Int!) {
  repository(owner: $owner, name: $repo) {
    issue(number: $issue) {
      closedByPullRequestsReferences(first: 100) {
        pageInfo { hasNextPage }
        nodes {
          number state baseRefName headRefOid
          repository { nameWithOwner }
        }
      }
    }
  }
}`

const responseSchema = lazyZodSchema(() => {
  const repo = z.object({ nameWithOwner: z.string() })
  return z.object({
    data: z.object({
      repository: z.object({
        issue: z
          .object({
            closedByPullRequestsReferences: z.object({
              pageInfo: z.object({ hasNextPage: z.boolean() }),
              nodes: z.array(
                z.object({
                  number: z.number().int().positive(),
                  state: z.string(),
                  baseRefName: z.string(),
                  headRefOid: z.string(),
                  repository: repo
                })
              )
            })
          })
          .nullable()
      })
    })
  })
})

export async function findGitHubWorkflowPR(
  issue: GitHubWorkflowIssue,
  headSha: string,
  base: string,
  signal: AbortSignal
): Promise<number | undefined> {
  const [owner, repo] = issue.repository.split('/')
  const { stdout } = await ghExecFileAsync(
    [
      'api',
      'graphql',
      '-f',
      `query=${query}`,
      '-f',
      `owner=${owner}`,
      '-f',
      `repo=${repo}`,
      '-F',
      `issue=${issue.number}`
    ],
    { host: 'github.com', idempotent: true, timeout: 15_000, signal }
  )
  const candidates = responseSchema.parse(JSON.parse(stdout)).data.repository.issue
    ?.closedByPullRequestsReferences
  const matches = candidates?.nodes.filter(
    (pr) =>
      pr.state === 'OPEN' &&
      pr.baseRefName === base &&
      pr.headRefOid === headSha &&
      pr.repository.nameWithOwner.toLowerCase() === issue.repository
  )
  if (candidates?.pageInfo.hasNextPage || (matches?.length ?? 0) > 1) {
    throw new Error('More than one pull request may match the tested commit and issue.')
  }
  return matches?.[0]?.number
}
