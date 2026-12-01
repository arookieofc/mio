import type { PRFilesCombinedDiffViewerProps } from '@/components/github/pr-file-diff-mapping'
import { SelectedCommitFiles } from '../commits/selected-commit'
import { PRFilesCombinedDiffViewer } from './combined-diff-viewer'
import { PRCommitSelector } from './commit-selector'

export function PRFilesByCommit({
  selectedOid,
  onSelectCommit,
  ...props
}: PRFilesCombinedDiffViewerProps & {
  selectedOid?: string
  onSelectCommit: (oid: string | null) => void
}): React.JSX.Element {
  const commit = props.commits?.find((entry) => entry.oid === selectedOid)
  const selector = (
    <PRCommitSelector
      commits={props.commits}
      commitCount={props.commitCount}
      prUrl={props.prUrl}
      selectedOid={commit?.oid}
      onSelect={onSelectCommit}
    />
  )
  if (!commit) {
    return <PRFilesCombinedDiffViewer key="all" {...props} commitSelector={selector} />
  }
  return (
    <SelectedCommitFiles
      key={commit.oid}
      commit={commit}
      repoPath={props.repoPath}
      repoId={props.repoId}
      sourceContext={props.sourceContext}
      prRepo={props.prRepo}
      prNumber={props.prNumber}
      selector={selector}
      render={({ files, parentSha, contentRepo }) => (
        <PRFilesCombinedDiffViewer
          {...props}
          files={files}
          prRepo={contentRepo}
          headSha={commit.oid}
          baseSha={parentSha ?? commit.oid}
          comments={[]}
          historicalCommit={commit}
          commitSelector={selector}
        />
      )}
    />
  )
}
