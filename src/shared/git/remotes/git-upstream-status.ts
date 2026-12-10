import type { GitUpstreamStatus } from '../status/git-status-types'
import { iterateTextLines as iterateGitOutputLines } from '../../text/text-lines'
import { parseGitRevListAheadBehindCounts } from '../refs/git-rev-list-output'

export type GitCommandRunner = (args: string[]) => Promise<{ stdout: string }>

export function upstreamOnlyCommitsArePatchEquivalent(cherryMarkOutput: string): boolean {
  let hasCommit = false
  for (const rawLine of iterateGitOutputLines(cherryMarkOutput)) {
    const line = rawLine.trim()
    if (!line) {
      continue
    }
    hasCommit = true
    if (!line.startsWith('=')) {
      return false
    }
  }
  return hasCommit
}

export type DivergedUpstreamProbe = {
  behindCommitsArePatchEquivalent: boolean
  // The upstream tip, so a marker set at rebase time notices any later fetch that moves it.
  upstreamOid?: string
}

export async function getGitUpstreamStatusForRef(
  runGit: GitCommandRunner,
  upstreamRef: string,
  upstreamName: string,
  probeDivergedUpstream?: (upstreamRef: string) => Promise<DivergedUpstreamProbe>
): Promise<GitUpstreamStatus> {
  const { stdout } = await runGit(['rev-list', '--left-right', '--count', `HEAD...${upstreamRef}`])
  const counts = parseGitRevListAheadBehindCounts(stdout)
  if (counts.status === 'unexpected-field-count') {
    throw new Error(`Unexpected git rev-list output: ${JSON.stringify(stdout)}`)
  }
  if (counts.status === 'unparseable-counts') {
    throw new Error(`Unparseable git rev-list counts: ${JSON.stringify(stdout)}`)
  }

  const diverged =
    counts.ahead > 0 && counts.behind > 0 && probeDivergedUpstream
      ? await probeDivergedUpstream(upstreamRef)
      : undefined

  return {
    hasUpstream: true,
    upstreamName,
    ahead: counts.ahead,
    behind: counts.behind,
    ...(diverged
      ? {
          behindCommitsArePatchEquivalent: diverged.behindCommitsArePatchEquivalent,
          ...(diverged.upstreamOid ? { upstreamOid: diverged.upstreamOid } : {})
        }
      : {})
  }
}

/** Reads `%m %H` right-only cherry-mark lines in topo order, where the upstream tip comes first. */
export function parseDivergedUpstreamProbe(cherryMarkOutput: string): DivergedUpstreamProbe {
  let upstreamOid: string | undefined
  for (const rawLine of iterateGitOutputLines(cherryMarkOutput)) {
    const oid = rawLine.trim().split(/\s+/)[1]
    if (oid) {
      upstreamOid = oid
      break
    }
  }
  return {
    behindCommitsArePatchEquivalent: upstreamOnlyCommitsArePatchEquivalent(cherryMarkOutput),
    ...(upstreamOid ? { upstreamOid } : {})
  }
}

export function shouldForcePushWithLeaseForUpstream(
  status: GitUpstreamStatus | undefined
): boolean {
  return (
    status?.hasUpstream === true &&
    status.ahead > 0 &&
    status.behind > 0 &&
    status.behindCommitsArePatchEquivalent === true
  )
}

// Create PR auto-prepare can fast-forward only behind-only branches with no local unique commits; share eligibility with intent resolution.
export function isBehindOnlyUpstream(status: GitUpstreamStatus | undefined): boolean {
  return status?.hasUpstream === true && status.ahead === 0 && status.behind > 0
}
