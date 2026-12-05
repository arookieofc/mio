import { z } from 'zod'
import { lazyZodSchema } from '../../../shared/schema/lazy-zod-schema'
import { ghExecFileAsync } from '../../git/command-runner/hosted-cli/gh-exec-file'
import type { GitHubWorkflowIssue } from '../../../shared/automations/github-workflow-gate'

const pullRequestSchema = lazyZodSchema(() => {
  const commitSha = z.string().regex(/^[a-f0-9]{40}$/i)
  const checkSchema = z.discriminatedUnion('__typename', [
    z.object({
      __typename: z.literal('CheckRun'),
      name: z.string(),
      status: z.string(),
      conclusion: z.string().nullable(),
      detailsUrl: z.string().nullable(),
      isRequired: z.boolean()
    }),
    z.object({
      __typename: z.literal('StatusContext'),
      context: z.string(),
      state: z.string(),
      targetUrl: z.string().nullable(),
      isRequired: z.boolean()
    })
  ])
  return z.object({
    url: z.string(),
    number: z.number().int().positive(),
    baseRefName: z.string(),
    headRefOid: commitSha,
    state: z.enum(['OPEN', 'CLOSED', 'MERGED']),
    isDraft: z.boolean(),
    mergeCommit: z.object({ oid: commitSha }).nullable(),
    closingIssuesReferences: z.object({
      nodes: z.array(
        z.object({
          number: z.number(),
          repository: z.object({ nameWithOwner: z.string() })
        })
      )
    }),
    commits: z.object({
      nodes: z
        .array(
          z.object({
            commit: z.object({
              oid: commitSha,
              statusCheckRollup: z
                .object({
                  contexts: z.object({
                    nodes: z.array(checkSchema),
                    pageInfo: z.object({ hasNextPage: z.boolean() })
                  })
                })
                .nullable()
            })
          })
        )
        .max(1)
    })
  })
})

export type GitHubWorkflowPR = z.infer<typeof pullRequestSchema>

const QUERY = `
  query($owner: String!, $repo: String!, $number: Int!) {
    repository(owner: $owner, name: $repo) {
      pullRequest(number: $number) {
        url number baseRefName headRefOid state isDraft mergeCommit { oid }
        closingIssuesReferences(first: 100) {
          nodes { number repository { nameWithOwner } }
        }
        commits(last: 1) {
          nodes {
            commit {
              oid
              statusCheckRollup {
                contexts(first: 100) {
                  pageInfo { hasNextPage }
                  nodes {
                    __typename
                    ... on CheckRun { name status conclusion detailsUrl isRequired(pullRequestNumber: $number) }
                    ... on StatusContext { context state targetUrl isRequired(pullRequestNumber: $number) }
                  }
                }
              }
            }
          }
        }
      }
    }
  }
`

export async function readGitHubWorkflowPR(
  issue: GitHubWorkflowIssue,
  number: number,
  signal?: AbortSignal
): Promise<GitHubWorkflowPR> {
  const [owner, repo] = issue.repository.split('/')
  const { stdout } = await ghExecFileAsync(
    [
      'api',
      'graphql',
      '-f',
      `query=${QUERY}`,
      '-f',
      `owner=${owner}`,
      '-f',
      `repo=${repo}`,
      '-F',
      `number=${number}`
    ],
    { host: 'github.com', idempotent: true, timeout: 15_000, signal }
  )
  const response = z
    .object({
      data: z.object({
        repository: z.object({ pullRequest: pullRequestSchema })
      })
    })
    .parse(JSON.parse(stdout))
  const pr = response.data.repository.pullRequest
  const expectedUrl = `https://github.com/${issue.repository}/pull/${number}`
  if (pr.number !== number || pr.url.toLowerCase() !== expectedUrl) {
    throw new Error('GitHub returned a pull request outside this workflow repository.')
  }
  if (
    !pr.closingIssuesReferences.nodes.some(
      (item) =>
        item.number === issue.number &&
        item.repository.nameWithOwner.toLowerCase() === issue.repository
    )
  ) {
    throw new Error(`The pull request must link to issue #${issue.number} with a closing keyword.`)
  }
  return pr
}
