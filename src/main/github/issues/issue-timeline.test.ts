import { describe, expect, it } from 'vitest'

import type { GitHubIssueTimelineItem } from '../../../shared/github/comments/comment-types'
import { mapRestTimelineEvent, suppressMergedClosedDuplicates } from './issue-timeline'

describe('mapRestTimelineEvent', () => {
  it('uses submitted_at and the review state for reviewed rows', () => {
    const item = mapRestTimelineEvent({
      event: 'reviewed',
      id: 12,
      submitted_at: '2026-11-30T03:22:49Z',
      state: 'approved',
      body: 'lgtm',
      commit_id: 'abc123',
      html_url: 'https://github.com/cli/cli/pull/1#pullrequestreview-12',
      user: { login: 'reviewer', avatar_url: 'https://x/avatar' }
    })
    expect(item).toMatchObject({
      event: 'reviewed',
      actor: 'reviewer',
      createdAt: '2026-11-30T03:22:49Z',
      reviewState: 'approved',
      hasReviewBody: true,
      commitSha: 'abc123'
    })
  })

  it('uses the commit author date and identity for committed rows', () => {
    const item = mapRestTimelineEvent({
      event: 'committed',
      sha: 'deadbeef1234567',
      message: 'fix: first line\n\nbody',
      html_url: 'https://github.com/cli/cli/commit/deadbeef',
      author: { name: 'BagToad', date: '2026-11-26T17:58:02Z' }
    })
    expect(item).toMatchObject({
      event: 'committed',
      actor: 'BagToad',
      createdAt: '2026-11-26T17:58:02Z',
      commitSha: 'deadbeef1234567',
      commitMessage: 'fix: first line'
    })
  })

  it('drops rows without any timestamp', () => {
    expect(mapRestTimelineEvent({ event: 'merged', id: 1 })).toBeNull()
  })

  it('maps review requests to the requested user or team', () => {
    expect(
      mapRestTimelineEvent({
        event: 'review_requested',
        created_at: '2026-11-30T03:18:23Z',
        actor: { login: 'requester' },
        requested_team: { slug: 'code-reviewers' }
      })
    ).toMatchObject({ requestedReviewer: 'code-reviewers' })
    expect(
      mapRestTimelineEvent({
        event: 'review_requested',
        created_at: '2026-11-30T03:18:23Z',
        actor: { login: 'requester' },
        requested_reviewer: { login: 'tidy-dev' }
      })
    ).toMatchObject({ requestedReviewer: 'tidy-dev' })
  })

  it('maps labels and renames', () => {
    expect(
      mapRestTimelineEvent({
        event: 'labeled',
        created_at: '2026-11-30T03:18:33Z',
        actor: { login: 'bot' },
        label: { name: 'external' }
      })
    ).toMatchObject({ labelName: 'external' })
    expect(
      mapRestTimelineEvent({
        event: 'renamed',
        created_at: '2026-11-30T18:06:58Z',
        actor: { login: 'author' },
        rename: { from: 'old', to: 'new' }
      })
    ).toMatchObject({ renameFrom: 'old', renameTo: 'new' })
  })
})

describe('suppressMergedClosedDuplicates', () => {
  const base = {
    id: '1',
    actor: 'user',
    actorAvatarUrl: ''
  }
  function row(
    event: GitHubIssueTimelineItem['event'],
    createdAt: string
  ): GitHubIssueTimelineItem {
    return { ...base, id: `${event}:${createdAt}`, event, createdAt }
  }

  it('drops a closed row emitted next to a merged row', () => {
    const items = suppressMergedClosedDuplicates([
      row('committed', '2026-11-26T18:00:00Z'),
      row('closed', '2026-11-26T19:38:30Z'),
      row('merged', '2026-11-26T19:38:30Z')
    ])
    expect(items.map((item) => item.event)).toEqual(['committed', 'merged'])
  })

  it('keeps a closed row far from any merge', () => {
    const items = suppressMergedClosedDuplicates([
      row('closed', '2026-11-26T10:00:00Z'),
      row('reopened', '2026-11-26T12:00:00Z'),
      row('merged', '2026-11-26T19:38:30Z')
    ])
    expect(items.map((item) => item.event)).toEqual(['closed', 'reopened', 'merged'])
  })

  it('keeps plain closed rows when no merge exists', () => {
    const items = suppressMergedClosedDuplicates([row('closed', '2026-11-30T06:38:32Z')])
    expect(items).toHaveLength(1)
  })
})
