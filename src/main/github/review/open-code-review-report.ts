import * as z from 'zod'
import { parseJsonOrNull } from '../../../shared/json-stream/parse-json-or-null'
import { lazyZodSchema } from '../../../shared/schema/lazy-zod-schema'
import type { ProcessResult } from '@mio/process-host/process-spec'

export type OpenCodeReviewVerdict = 'pass' | 'needs_changes' | 'inconclusive'
export type ReviewConclusion = { verdict: OpenCodeReviewVerdict; report: string }

const configuredExclusions = new Set([
  'default_path',
  'user_exclude',
  'gitignore',
  'secret_exclude',
  'provider_directory'
])

const reviewSchema = lazyZodSchema(() => {
  const item = z.object({ item_id: z.string().min(1), path: z.string().min(1) })
  return z.object({
    status: z.literal('complete'),
    manifest: z.object({
      schema_version: z.literal('ocr.run-manifest/v1'),
      run_id: z.string().min(1),
      operation: z.literal('review'),
      input: z.object({
        mode: z.enum(['workspace', 'range']),
        requested_from: z.string().optional()
      }),
      terminal_state: z.literal('complete'),
      run_failure: z.null().optional(),
      coverage: z.object({
        selected: z.array(item).min(1),
        completed: z.array(item),
        failed: z.array(z.unknown()).length(0),
        waived: z.array(z.unknown()).length(0),
        reused: z.array(z.unknown()).length(0),
        excluded: z.array(z.object({ path: z.string().min(1), exclude_reason: z.string().min(1) }))
      })
    }),
    summary: z.object({
      comments: z.int().nonnegative(),
      budget_exceeded: z.literal(false).optional()
    }),
    comments: z
      .array(
        z.object({
          path: z.string().min(1),
          start_line: z.int().nonnegative(),
          content: z.string().min(1),
          severity: z.string().optional()
        })
      )
      .nullable()
  })
})

export function readOpenCodeReview(result: ProcessResult, base?: string): ReviewConclusion {
  if (result.code !== 0 || result.signal || result.timedOut || result.outputTruncated) {
    return {
      verdict: 'inconclusive',
      report: ['OCR did not return a complete review.', result.stderr.trim()]
        .filter(Boolean)
        .join('\n')
    }
  }
  const raw = parseJsonOrNull(result.stdout)
  const review = reviewSchema.safeParse(raw)
  if (!review.success) {
    const detail =
      raw && typeof raw === 'object' && 'message' in raw && typeof raw.message === 'string'
        ? raw.message
        : ''
    return {
      verdict: 'inconclusive',
      report: ['OCR returned no complete review manifest.', detail].filter(Boolean).join('\n')
    }
  }
  const { manifest, summary } = review.data
  if (
    manifest.input.mode !== (base ? 'range' : 'workspace') ||
    manifest.input.requested_from !== base
  ) {
    return {
      verdict: 'inconclusive',
      report: 'OCR reviewed a different input from the requested changes.'
    }
  }
  const comments = review.data.comments ?? []
  const { selected, completed, excluded } = manifest.coverage
  const paths = new Map(completed.map((item) => [item.item_id, item.path]))
  if (
    paths.size !== selected.length ||
    completed.length !== selected.length ||
    new Set(selected.map((item) => item.item_id)).size !== selected.length ||
    selected.some((item) => paths.get(item.item_id) !== item.path) ||
    comments.length !== summary.comments
  ) {
    return { verdict: 'inconclusive', report: 'OCR coverage or finding counts are inconsistent.' }
  }
  const report = [
    `OCR ${manifest.run_id}: reviewed ${completed.length} selected file(s), ${excluded.length} excluded, ${comments.length} finding(s).`,
    ...excluded.map((item) => `Excluded: ${item.path} (${item.exclude_reason})`),
    ...comments.map(
      (comment) =>
        `${comment.path}:${comment.start_line} [${comment.severity || 'unrated'}] ${comment.content}`
    )
  ].join('\n')
  if (comments.some((comment) => comment.severity !== 'low')) {
    return { verdict: 'needs_changes', report }
  }
  return {
    verdict: excluded.every((item) => configuredExclusions.has(item.exclude_reason))
      ? 'pass'
      : 'inconclusive',
    report
  }
}
