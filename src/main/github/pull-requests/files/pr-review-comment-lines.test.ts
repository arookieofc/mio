import { describe, expect, it } from 'vitest'

import {
  getPRReviewCommentLineNumbersBySideFromPatch,
  getPRReviewCommentLineNumbersFromPatch
} from './pr-review-comment-lines'

describe('getPRReviewCommentLineNumbersBySideFromPatch', () => {
  it('keeps old and new coordinates across hunks of a renamed file', () => {
    const patch = [
      'diff --git a/old.ts b/new.ts',
      'similarity index 75%',
      'rename from old.ts',
      'rename to new.ts',
      '--- a/old.ts',
      '+++ b/new.ts',
      '@@ -10,3 +20,4 @@ function example() {',
      ' const kept = true',
      '--- a/body.ts',
      '+++ b/body.ts',
      '+const added = true',
      ' return kept',
      '@@ -40,2 +51,2 @@ function other() {',
      ' done()',
      '-removeMe()',
      '\\ No newline at end of file',
      '+addMe()'
    ].join('\r\n')

    expect(getPRReviewCommentLineNumbersBySideFromPatch(patch)).toEqual({
      left: [10, 11, 12, 40, 41],
      right: [20, 21, 22, 23, 51, 52]
    })
    expect(getPRReviewCommentLineNumbersFromPatch(patch)).toEqual([20, 21, 22, 23, 51, 52])
  })

  it('treats omitted counts as one and leaves explicit zero-count ranges empty', () => {
    const patch = [
      '@@ -0,0 +1 @@',
      '+inserted at start',
      '@@ -9,0 +11 @@',
      '+inserted after line nine',
      '--- a/next.ts',
      '+++ b/next.ts',
      '@@ -20 +20,0 @@',
      '-removed',
      '--- a/final.ts',
      '+++ b/final.ts'
    ].join('\n')

    expect(getPRReviewCommentLineNumbersBySideFromPatch(patch)).toEqual({
      left: [20],
      right: [1, 11]
    })
  })

  it('preserves offsets through blank context rows', () => {
    const patch = ['@@ -12,3 +19,4 @@', ' context', '', ' ', '+inserted'].join('\n')

    expect(getPRReviewCommentLineNumbersBySideFromPatch(patch)).toEqual({
      left: [12, 14],
      right: [19, 21, 22]
    })
  })

  it('keeps only supplied hunk rows when a patch is cut short', () => {
    const patch = [
      '@@ -4,3 +7,4 @@',
      ' context',
      '-old',
      '+new',
      'diff --git a/next.ts b/next.ts',
      '--- a/next.ts',
      '+++ b/next.ts'
    ].join('\n')

    expect(getPRReviewCommentLineNumbersBySideFromPatch(patch)).toEqual({
      left: [4, 5],
      right: [7, 8]
    })
  })

  it('returns empty line lists for absent and metadata-only patches', () => {
    expect(getPRReviewCommentLineNumbersBySideFromPatch(undefined)).toEqual({ left: [], right: [] })
    expect(
      getPRReviewCommentLineNumbersBySideFromPatch('rename from a.ts\nrename to b.ts')
    ).toEqual({ left: [], right: [] })
  })
})
