import { useEffect } from 'react'
import type { GitUpstreamStatus } from '../../../../../../shared/git/status/git-status-types'
import type { SourceControlWorktreeOperationState } from '../panel/use-worktree-operation-state'
import type { MioRebaseMarker } from '../panel/worktree-operation-store'
import { mioRebaseMarkerIsRetired, mioRebaseMarkerMatches } from './mio-rebase-marker'

/** After Mio's own rebase, hide Pull/Sync/FF/Push while the branch still diverges from the same tip. */
export function useMioRebaseMarker({
  branchName,
  operationStore,
  mioRebase,
  remoteStatus
}: {
  branchName: string
  operationStore: SourceControlWorktreeOperationState['operationStore']
  mioRebase: MioRebaseMarker | null
  remoteStatus: GitUpstreamStatus | undefined
}): boolean {
  const applies = mioRebase !== null && mioRebaseMarkerMatches(mioRebase, branchName, remoteStatus)
  const retired =
    mioRebase !== null && mioRebaseMarkerIsRetired(mioRebase, branchName, remoteStatus)
  // Readings right after the rebase are still pre-rebase ones; only a seen match arms mismatch retirement.
  const promote = applies && mioRebase?.state === 'done'
  const matchedBehind = remoteStatus?.behind
  useEffect(() => {
    const current = operationStore.getState().mioRebase
    if (retired) {
      operationStore.setState({ mioRebase: null })
    } else if (promote && current) {
      operationStore.setState({
        mioRebase: { ...current, state: 'active', behind: matchedBehind }
      })
    }
  }, [matchedBehind, operationStore, promote, retired])
  return applies && !retired
}
