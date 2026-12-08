import { runProcess } from '@mio/process-host'

export type OpenCodeReviewMode = 'delegate' | 'native'

export type OpenCodeReviewRequest = {
  workdir: string
  mode?: OpenCodeReviewMode
  base?: string
  timeoutMs?: number
  signal?: AbortSignal
}

export type OpenCodeReviewVerdict = 'pass' | 'needs_changes' | 'inconclusive'

export type OpenCodeReviewResult = {
  verdict: OpenCodeReviewVerdict
  report: string
  args: readonly string[]
}

function verdictFromOutput(output: string): OpenCodeReviewVerdict {
  const summary = output.trim()
  if (/^(?:verdict:[ \t]*)?(?:pass|approved|no blocking issues)\.?$/i.test(summary)) {
    return 'pass'
  }
  if (
    /^(?:verdict:[ \t]*)?(?:needs[_ ]changes|request changes|blocking)(?:[.:][^\r\n]*)?$/i.test(
      summary
    )
  ) {
    return 'needs_changes'
  }
  return 'inconclusive'
}

export async function runOpenCodeReview(
  request: OpenCodeReviewRequest
): Promise<OpenCodeReviewResult> {
  const mode = request.mode ?? 'delegate'
  const args =
    mode === 'native'
      ? ['review', '--base', request.base ?? 'HEAD~1']
      : ['review', '--delegate', '--base', request.base ?? 'HEAD~1']
  const result = await runProcess({
    program: 'ocr',
    args,
    cwd: request.workdir,
    signal: request.signal,
    timeoutMs: request.timeoutMs ?? 300_000
  })
  const output = `${result.stdout ?? ''}\n${result.stderr ?? ''}`.trim()
  const complete =
    result.code === 0 && !result.signal && !result.timedOut && !result.outputTruncated
  const verdict = complete ? verdictFromOutput(result.stdout) : 'inconclusive'
  const report =
    verdict === 'inconclusive'
      ? [
          complete
            ? 'OCR returned no recognized verdict.'
            : 'OCR did not return a complete review.',
          output
        ]
          .filter(Boolean)
          .join('\n')
      : output
  return { verdict, report, args }
}
