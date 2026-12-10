import { gitExecFileAsync, gitExecFileAsyncBuffer } from '../../git/command-runner/git-exec-file'
import { offlineGitEnv } from '../../git/command-runner/git-environment/git-process-env'
import { gitReadOptionsForWorktree } from '../../git/command-runner/git-runtime-options'
import { isFullGitObjectId } from '../../git/refs/resolution/commit-object-ref'
import { PROJECT_COVERAGE_SOURCE_LIMIT } from '../../../shared/rpc-contract/editor/openidea-coverage'

function gitOptions(root: string) {
  return {
    ...gitReadOptionsForWorktree(root),
    env: offlineGitEnv({ ...process.env, GIT_NO_REPLACE_OBJECTS: '1' }),
    maxBuffer: PROJECT_COVERAGE_SOURCE_LIMIT,
    timeout: 5_000
  }
}

export type CoverageRevision = { commit: string; prefix: string }

export async function resolveCoverageRevision(
  root: string,
  commit: string
): Promise<CoverageRevision> {
  if (!isFullGitObjectId(commit)) {
    throw new Error('Enter a full commit SHA from the coverage run.')
  }
  try {
    const options = gitOptions(root)
    const [{ stdout: oid }, { stdout: prefix }] = await Promise.all([
      gitExecFileAsync(['rev-parse', '--verify', '--quiet', `${commit.trim()}^{commit}`], options),
      gitExecFileAsync(['rev-parse', '--show-prefix'], options)
    ])
    const resolved = oid.trim()
    if (!isFullGitObjectId(resolved)) {
      throw new Error('Invalid commit')
    }
    return { commit: resolved, prefix: prefix.replace(/\r?\n$/u, '') }
  } catch {
    throw new Error('The report commit is unavailable in this workspace’s local Git objects.')
  }
}

export async function coverageRevisionBlob(
  root: string,
  revision: CoverageRevision,
  relativePath: string
): Promise<Buffer | null> {
  const revisionPath = [revision.commit, revision.prefix + relativePath].join(':')
  const result = await gitExecFileAsyncBuffer(
    ['cat-file', 'blob', '--', revisionPath],
    gitOptions(root)
  ).catch(() => null)
  return result?.stdout ?? null
}
