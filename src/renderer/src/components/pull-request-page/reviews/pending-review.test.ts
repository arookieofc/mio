// @vitest-environment happy-dom
import { act, cleanup, renderHook } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { usePendingPRReview } from './pending-review'

afterEach(() => {
  cleanup()
  window.sessionStorage.clear()
})

const leftComment = {
  path: 'src/example.ts',
  line: 12,
  side: 'LEFT',
  startLine: 10,
  body: 'Check this range.'
} as const

it('restores both sides and their IDs in the original account and head after a reload', async () => {
  const scopeKey = JSON.stringify(['local', 'octocat', 'example/repo', 8])
  const initial = renderHook(() => usePendingPRReview(scopeKey, 'first-head'))
  act(() => {
    initial.result.current.addComment(leftComment)
    initial.result.current.addComment({ ...leftComment, side: 'RIGHT' })
  })
  const [left, right] = initial.result.current.comments
  expect(left.id).not.toBe(right.id)
  initial.unmount()

  vi.resetModules()
  const { usePendingPRReview: useReloadedPendingPRReview } = await import('./pending-review')
  const props: { scope: string; head?: string } = { scope: scopeKey, head: 'first-head' }
  const reopened = renderHook(({ scope, head }) => useReloadedPendingPRReview(scope, head), {
    initialProps: props
  })
  const expected = [
    {
      id: left.id,
      path: 'src/example.ts',
      line: 12,
      side: 'LEFT',
      startLine: 10,
      body: 'Check this range.'
    },
    {
      id: right.id,
      path: 'src/example.ts',
      line: 12,
      side: 'RIGHT',
      startLine: 10,
      body: 'Check this range.'
    }
  ]
  expect(reopened.result.current.comments).toEqual(expected)

  reopened.rerender({ ...props, scope: JSON.stringify(['local', 'other', 'example/repo', 8]) })
  expect(reopened.result.current.comments).toEqual([])
  reopened.rerender({ ...props, head: 'second-head' })
  expect(reopened.result.current.comments).toEqual([])
  reopened.rerender({ ...props, head: undefined })
  expect(reopened.result.current.addComment(leftComment)).toBe(false)
  reopened.rerender(props)
  expect(reopened.result.current.comments).toEqual(expected)
})

it('persists concurrent additions and replacements when a submitted snapshot is cleared twice', async () => {
  const scopeKey = JSON.stringify(['local', 'octocat', 'example/repo', 9])
  const files = renderHook(() => usePendingPRReview(scopeKey, 'head'))
  const review = renderHook(() => usePendingPRReview(scopeKey, 'head'))

  act(() => {
    expect(files.result.current.addComment(leftComment)).toBe(true)
    expect(review.result.current.addComment(leftComment)).toBe(true)
    expect(review.result.current.addComment({ ...leftComment, body: 'Also submitted.' })).toBe(true)
  })
  expect(files.result.current.comments.map(({ body }) => body)).toEqual([
    'Check this range.',
    'Also submitted.'
  ])
  const submittedIds = review.result.current.comments.map(({ id }) => id)
  const clearSubmitted = review.result.current.clearSubmitted
  review.unmount()

  act(() => {
    files.result.current.removeComment(submittedIds[0])
    files.result.current.addComment(leftComment)
    files.result.current.addComment({ ...leftComment, body: 'Added during submission.' })
  })
  const replacement = files.result.current.comments.find(({ body }) => body === 'Check this range.')
  expect(replacement?.id).not.toBe(submittedIds[0])

  act(() => {
    clearSubmitted(submittedIds)
    clearSubmitted(submittedIds)
  })
  const remainingBodies = ['Check this range.', 'Added during submission.']
  expect(files.result.current.comments.map(({ body }) => body)).toEqual(remainingBodies)
  files.unmount()

  vi.resetModules()
  const { usePendingPRReview: useReloadedPendingPRReview } = await import('./pending-review')
  const reopened = renderHook(() => useReloadedPendingPRReview(scopeKey, 'head'))
  expect(reopened.result.current.comments.map(({ body }) => body)).toEqual(remainingBodies)
})
