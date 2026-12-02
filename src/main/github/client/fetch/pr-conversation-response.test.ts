import { expect, it } from 'vitest'
import { getPRInlineCommentPlacement } from '../../../../shared/github/comments/pr-inline-comment-placement'
import { readCompletePRConversation } from './pr-conversation-pagination'
import { parsePRConversationResponse, parseRestPRCommentPage } from './pr-conversation-response'

function reviewComment(databaseId: number) {
  return {
    id: `comment-${databaseId}`,
    databaseId,
    author: null,
    body: 'Review comment',
    createdAt: '2026-01-01T00:00:00Z',
    url: `https://github.com/acme/repo/pull/1#discussion_r${databaseId}`,
    path: 'reviewed.ts'
  }
}

async function parseThreads(...threads: Record<string, unknown>[]) {
  const nodes = threads.map((thread, index) => ({
    id: `thread-${index + 1}`,
    isResolved: false,
    line: null,
    startLine: null,
    originalLine: null,
    originalStartLine: null,
    comments: { nodes: [reviewComment(index + 1)] },
    ...thread
  }))
  const response = { data: { repository: { pullRequest: { reviewThreads: { nodes } } } } }
  return (await parsePRConversationResponse(JSON.stringify(response))).reviewComments
}

it('preserves the diff side and current coordinates for threads and replies', async () => {
  const comments = await parseThreads(
    {
      diffSide: 'LEFT',
      line: 21,
      startLine: 19,
      originalLine: 16,
      originalStartLine: 14,
      comments: { nodes: [reviewComment(1), reviewComment(3)] }
    },
    { diffSide: 'RIGHT', line: 41, originalLine: 35, originalStartLine: 33 }
  )

  expect(comments).toMatchObject([
    { id: 1, diffSide: 'LEFT', line: 21, startLine: 19, isOutdated: false },
    { id: 3, diffSide: 'LEFT', line: 21, startLine: 19, isOutdated: false },
    { id: 2, diffSide: 'RIGHT', line: 41, startLine: undefined, isOutdated: false }
  ])
})

it('keeps historical coordinates out of the current diff', async () => {
  const comments = await parseThreads(
    {
      diffSide: 'LEFT',
      isOutdated: true,
      line: 21,
      startLine: 19,
      originalLine: 16,
      originalStartLine: 14
    },
    { diffSide: 'RIGHT', originalLine: 31, originalStartLine: 29 },
    { diffSide: 'LEFT', isOutdated: false, originalLine: 50 }
  )

  expect(comments).toMatchObject([
    { diffSide: 'LEFT', line: 16, startLine: 14, isOutdated: true },
    { diffSide: 'RIGHT', line: 31, startLine: 29, isOutdated: true },
    { diffSide: 'LEFT', line: undefined, isOutdated: false }
  ])
  expect(comments.map(getPRInlineCommentPlacement)).toEqual([null, null, null])
})

it('retains GraphQL comments with unknown or omitted sides', async () => {
  const comments = await parseThreads({ diffSide: 'UNKNOWN', line: 8 }, { line: 12 })

  expect(comments.map(({ diffSide, line }) => [diffSide, line])).toEqual([
    [undefined, 8],
    [undefined, 12]
  ])
})

it('uses the latest thread anchor when a push outdates it between reply pages', async () => {
  const lastPage = { hasNextPage: false, endCursor: null }
  const thread = {
    id: 'thread-1',
    isResolved: false,
    isOutdated: false,
    diffSide: 'LEFT',
    line: 21,
    startLine: null,
    originalLine: 16,
    originalStartLine: null,
    comments: { nodes: [reviewComment(1)], pageInfo: { hasNextPage: true, endCursor: 'first' } }
  }
  const reviewThreads = { nodes: [thread], pageInfo: lastPage }
  const initial = JSON.stringify({ data: { repository: { pullRequest: { reviewThreads } } } })
  const next = {
    ...thread,
    isOutdated: true,
    line: null,
    comments: { nodes: [reviewComment(2)], pageInfo: lastPage }
  }
  const { reviewComments } = await readCompletePRConversation(initial, async () =>
    JSON.stringify({ data: { node: next } })
  )

  expect(reviewComments).toMatchObject([
    { id: 1, diffSide: 'LEFT', line: 16, isOutdated: true },
    { id: 2, diffSide: 'LEFT', line: 16, isOutdated: true }
  ])
  expect(reviewComments.map(getPRInlineCommentPlacement)).toEqual([null, null])
})

it('preserves recognized REST sides without deriving inline coordinates', async () => {
  const rows = ['LEFT', 'RIGHT', 'UNKNOWN', undefined].map((side, index) => ({
    id: index + 1,
    user: null,
    body: 'Review comment',
    html_url: `https://github.com/acme/repo/pull/1#discussion_r${index + 1}`,
    side,
    path: 'reviewed.ts',
    line: null,
    original_line: 16
  }))
  const { comments } = await parseRestPRCommentPage(JSON.stringify(rows), false, null)

  expect(comments.map(({ diffSide }) => diffSide)).toEqual(['LEFT', 'RIGHT', undefined, undefined])
  expect(comments.map(getPRInlineCommentPlacement)).toEqual([null, null, null, null])
})
