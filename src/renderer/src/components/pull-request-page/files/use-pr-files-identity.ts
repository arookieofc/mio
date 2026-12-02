import { useMemo } from 'react'
import {
  gitHubPRFileToBranchEntry,
  type PRFilesCombinedDiffViewerProps
} from '@/components/github/pr-file-diff-mapping'
import { githubRepoIdentityKey } from '../../../../../shared/github/repositories/repository-identity-key'
import { LOCAL_EXECUTION_HOST_ID } from '../../../../../shared/execution-host/execution-host'
import { getCombinedDiffBranchEntriesInTreeOrder } from '../../editor/combined-diff/browse-files/combined-diff-file-tree-filter'

export function usePRFilesIdentity({
  files,
  repoId,
  repoPath,
  prNumber,
  prRepo,
  headSha,
  baseSha,
  sourceContext,
  commitOid
}: Pick<
  PRFilesCombinedDiffViewerProps,
  'files' | 'repoId' | 'repoPath' | 'prNumber' | 'prRepo' | 'headSha' | 'baseSha' | 'sourceContext'
> & { commitOid?: string }) {
  const diffEntrySignature = useMemo(
    () =>
      JSON.stringify(
        files.map((file) => ({
          path: file.path,
          oldPath: file.oldPath ?? null,
          status: file.status,
          additions: file.additions,
          deletions: file.deletions,
          isBinary: file.isBinary
        }))
      ),
    [files]
  )
  const entries = useMemo(
    () => getCombinedDiffBranchEntriesInTreeOrder('commit', files.map(gitHubPRFileToBranchEntry)),
    [files]
  )
  const fileByPath = useMemo(() => new Map(files.map((file) => [file.path, file])), [files])
  // Why: section contents are fetched through sourceContext, so local and remote hosts must not share cache entries.
  const sourceScope = sourceContext?.hostId ?? LOCAL_EXECUTION_HOST_ID
  const entrySignature = useMemo(
    () =>
      JSON.stringify({
        repoId,
        prNumber,
        prRepo: prRepo ? githubRepoIdentityKey(prRepo) : null,
        sourceScope,
        headSha: headSha ?? null,
        baseSha: baseSha ?? null,
        files: diffEntrySignature
      }),
    [baseSha, diffEntrySignature, headSha, prNumber, prRepo, repoId, sourceScope]
  )
  const viewStateKey = useMemo(
    () =>
      [
        repoId || repoPath,
        prNumber,
        prRepo ? githubRepoIdentityKey(prRepo) : '',
        sourceScope,
        commitOid ?? ''
      ].join('\0'),
    [prNumber, prRepo, repoId, repoPath, sourceScope, commitOid]
  )
  return { entries, fileByPath, entrySignature, viewStateKey }
}
