import { runProcess } from '@mio/process-host'
import { delimiter, isAbsolute } from 'node:path'
import { normalizePathEntry } from '../../../shared/shell/command-resolution/node-cli-command-resolution'
import { resolveCliCommandAsync } from '../../../shared/shell/command-resolution/node-cli-command-async-resolution'
import { readOpenCodeReview, type ReviewConclusion } from './open-code-review-report'
export type { OpenCodeReviewVerdict } from './open-code-review-report'

export type OpenCodeReviewMode = 'delegate' | 'native'

export type OpenCodeReviewRequest = {
  workdir: string
  mode?: OpenCodeReviewMode
  /** Accept runs before commit. Set a base only for a committed range review. */
  base?: string
  timeoutMs?: number
  signal?: AbortSignal
}

export type OpenCodeReviewResult = ReviewConclusion & {
  args: readonly string[]
}

export async function runOpenCodeReview(
  request: OpenCodeReviewRequest
): Promise<OpenCodeReviewResult> {
  if (request.mode === 'delegate') {
    return {
      verdict: 'inconclusive',
      report: 'OCR delegate prepares input for a host agent. Select native review to run Accept.',
      args: []
    }
  }
  const args = ['review', '--format', 'json', '--audience', 'agent']
  if (request.base) {
    args.push('--from', request.base)
  }
  const pathEnv = (process.env.PATH ?? '')
    .split(delimiter)
    .map((entry) => normalizePathEntry(process.platform, entry.trim()))
    .filter(isAbsolute)
    .join(delimiter)
  const program = await resolveCliCommandAsync('ocr', { pathEnv })
  if (!isAbsolute(program)) {
    return {
      verdict: 'inconclusive',
      report:
        'Install Alibaba OpenCodeReview on the workspace host and configure its model provider.',
      args
    }
  }
  const result = await runProcess({
    program,
    args,
    cwd: request.workdir,
    signal: request.signal,
    timeoutMs: request.timeoutMs ?? 300_000
  })
  return { ...readOpenCodeReview(result, request.base), args }
}
