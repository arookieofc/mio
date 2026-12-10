import { describe, expect, it } from 'vitest'
import type { PRConversationEntry } from '../../../../../shared/source-control/review-comments/pr-conversation-entries'
import type {
  GitHubIssueTimelineItem,
  PRComment
} from '../../../../../shared/github/comments/comment-types'
import {
  filterPRReviewConversationEntries,
  summarizePRReviewComments
} from './pr-review-comments-summary-model'

function comment(overrides: Partial<PRComment> & Pick<PRComment, 'id'>): PRComment {
  return {
    author: 'reviewer',
    authorAvatarUrl: 'data:,',
    body: 'body',
    createdAt: '2026-01-01T00:00:00Z',
    url: `https://example.com/comment/${overrides.id}`,
    ...overrides
  }
}

function threadEntry(
  id: string,
  path: string | undefined,
  line: number | undefined,
  isResolved: boolean | undefined,
  createdAt = '2026-01-01T00:00:00Z',
  threadId = id
): PRConversationEntry {
  return {
    kind: 'comment',
    id: `thread:${threadId}`,
    createdAt,
    index: 0,
    group: {
      kind: 'thread',
      threadId,
      root: comment({
        id: Number(id.replace(/\D/g, '')),
        path,
        line,
        threadId,
        isResolved,
        createdAt
      }),
      replies: []
    }
  }
}

describe('PR review comments summary', () => {
  it('counts roots only and derives file jump entries from known thread anchors', () => {
    const entries: PRConversationEntry[] = [
      threadEntry('1', 'src/z.ts', 9, false, '2026-01-01T00:00:00Z'),
      threadEntry('2', 'src/a.ts', 4, true, '2026-01-01T01:00:00Z'),
      {
        kind: 'comment',
        id: 'thread:3',
        createdAt: '2026-01-01T02:00:00Z',
        index: 2,
        group: {
          kind: 'thread',
          threadId: '3',
          root: comment({ id: 3, path: 'src/a.ts', line: 4, threadId: '3', isResolved: false }),
          replies: [
            comment({ id: 4, threadId: '3', isResolved: false }),
            comment({ id: 5, threadId: '3', isResolved: false })
          ]
        }
      }
    ]

    const summary = summarizePRReviewComments(entries)
    expect(summary.counts).toEqual({ all: 3, open: 2, resolved: 1 })
    expect(summary.hasResolutionState).toBe(true)
    expect(summary.jumpEntries.map(({ path, line, status }) => ({ path, line, status }))).toEqual([
      { path: 'src/a.ts', line: 4, status: 'resolved' },
      { path: 'src/a.ts', line: 4, status: 'open' },
      { path: 'src/z.ts', line: 9, status: 'open' }
    ])
  })

  it('excludes review summary bodies attached to reviewed activities', () => {
    const body = comment({
      id: 1,
      createdAt: '2026-01-01T10:00:00Z',
      url: 'https://example.com/review/1'
    })
    const activity: GitHubIssueTimelineItem = {
      id: 'r1',
      event: 'reviewed',
      actor: 'reviewer',
      actorAvatarUrl: 'data:,',
      createdAt: body.createdAt,
      url: body.url,
      reviewState: 'approved',
      hasReviewBody: true
    }
    const entries: PRConversationEntry[] = [
      {
        kind: 'comment',
        id: 'comment:1',
        createdAt: body.createdAt,
        index: 0,
        group: { kind: 'standalone', comment: body }
      },
      { kind: 'activity', id: 'activity:r1', createdAt: activity.createdAt, activity, index: 1 }
    ]

    expect(summarizePRReviewComments(entries)).toMatchObject({
      counts: { all: 0, open: 0, resolved: 0 },
      hasResolutionState: false
    })
  })

  it('reports no resolution state when any thread lacks a confirmed boolean', () => {
    const entries = [
      threadEntry('1', 'src/a.ts', 1, false),
      threadEntry('2', 'src/b.ts', 2, undefined)
    ]

    expect(summarizePRReviewComments(entries).hasResolutionState).toBe(false)
  })

  it('filters threads by status but keeps timeline activities', () => {
    const entries: PRConversationEntry[] = [
      threadEntry('1', 'src/a.ts', 1, false),
      threadEntry('2', 'src/b.ts', 2, true),
      {
        kind: 'activity',
        id: 'activity:1',
        createdAt: '2026-01-01T03:00:00Z',
        index: 2,
        activity: {
          id: 'a1',
          event: 'labeled',
          actor: 'reviewer',
          actorAvatarUrl: 'data:,',
          createdAt: '2026-01-01T03:00:00Z',
          labelName: 'bug'
        }
      }
    ]

    expect(filterPRReviewConversationEntries(entries, 'open').map((entry) => entry.id)).toEqual([
      'thread:1',
      'activity:1'
    ])
    expect(filterPRReviewConversationEntries(entries, 'resolved').map((entry) => entry.id)).toEqual(
      ['thread:2', 'activity:1']
    )
  })
})
