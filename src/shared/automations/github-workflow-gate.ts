import * as z from 'zod'
import { lazyZodSchema } from '../schema/lazy-zod-schema'

export type GitHubWorkflowIssue = { repository: string; number: number }

export type GitHubWorkflowGate = (
  | { kind: 'checks'; base: string; required: string[]; passed: string; failed: string }
  | { kind: 'merge'; merged: string; changed: string }
) & { automatic?: true }

export type GitHubWorkflowCheck = {
  name: string
  state: 'passed' | 'failed' | 'pending'
  url?: string
}

export type GitHubWorkflowEvidence = {
  number: number
  base: string
  headSha: string
  url: string
  observedAt: number
} & (
  | {
      kind: 'checks'
      state: 'passed' | 'failed' | 'pending'
      checks: GitHubWorkflowCheck[]
      waitingFor?: 'draft' | 'checks'
    }
  | { kind: 'merge'; state: 'pending' | 'changed' }
  | { kind: 'merge'; state: 'merged'; mergeSha: string }
)

export const GitHubWorkflowGateSchema = lazyZodSchema(() => {
  const nodeId = z.string().regex(/^[a-zA-Z0-9][a-zA-Z0-9_-]{0,63}$/)
  return z.discriminatedUnion('kind', [
    z.strictObject({
      kind: z.literal('checks'),
      automatic: z.literal(true).optional(),
      base: z.string().trim().min(1).max(255),
      required: z.array(z.string().trim().min(1).max(200)).min(1).max(20),
      passed: nodeId,
      failed: nodeId
    }),
    z.strictObject({
      kind: z.literal('merge'),
      automatic: z.literal(true).optional(),
      merged: nodeId,
      changed: nodeId
    })
  ])
})

export function githubWorkflowIssueFromUrl(url: string | undefined): GitHubWorkflowIssue | null {
  if (!url) {
    return null
  }
  const parsed = URL.parse(url)
  const match = parsed?.pathname.match(/^\/([\w.-]+\/[\w.-]+)\/issues\/([1-9]\d*)\/?$/)
  const number = Number(match?.[2])
  return parsed?.origin === 'https://github.com' &&
    !parsed.username &&
    !parsed.password &&
    match &&
    Number.isSafeInteger(number)
    ? { repository: match[1].toLowerCase(), number }
    : null
}
