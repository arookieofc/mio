import { defineFixture } from '../../../component-fixtures/component-fixture'
import { PRReviewCommentsSummaryBar } from './PRReviewCommentsSummaryBar'
import type { PRReviewCommentsSummary } from './pr-review-comments-summary-model'

// Synthetic data only: invented paths, counts and anchors.
const summary: PRReviewCommentsSummary = {
  counts: { all: 6, open: 4, resolved: 2 },
  hasResolutionState: true,
  jumpEntries: [
    {
      groupId: 'thread:1',
      path: 'src/renderer/components/settings/AppearancePanel.tsx',
      line: 42,
      status: 'open'
    },
    {
      groupId: 'thread:2',
      path: 'src/renderer/hooks/use-workspace-lifecycle.ts',
      line: 118,
      status: 'open'
    },
    {
      groupId: 'thread:3',
      path: 'src/shared/settings/global-settings-schema.ts',
      line: 7,
      status: 'resolved'
    }
  ]
}

const emptySummary: PRReviewCommentsSummary = {
  counts: { all: 0, open: 0, resolved: 0 },
  hasResolutionState: false,
  jumpEntries: []
}

function Scene({
  value = summary,
  status = 'all'
}: {
  value?: PRReviewCommentsSummary
  status?: 'all' | 'open' | 'resolved'
}): React.JSX.Element {
  return (
    <PRReviewCommentsSummaryBar
      commentFilter="all"
      commentCounts={{ all: 9, human: 7, bot: 2 }}
      showAudienceFilter
      summary={value}
      statusFilter={status}
      onAudienceFilterChange={() => {}}
      onStatusFilterChange={() => {}}
      onJumpToComment={() => {}}
    />
  )
}

export const wide = defineFixture({ width: 960, render: () => <Scene /> })

export const narrow = defineFixture({ width: 560, render: () => <Scene /> })

export const resolvedFilter = defineFixture({
  width: 560,
  render: () => <Scene status="resolved" />
})

export const noThreadState = defineFixture({
  width: 560,
  render: () => <Scene value={emptySummary} />
})
