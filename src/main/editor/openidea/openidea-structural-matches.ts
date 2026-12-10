import { createHash } from 'node:crypto'
import {
  waitForPromiseWithSignal,
  throwIfSignalAborted
} from '../../../shared/concurrency/abort-signal-reason'
import type {
  OpenIdeaPosition,
  OpenIdeaRange
} from '../../../shared/rpc-contract/editor/openidea-params'
import type { startOpenIdeaServer } from './openidea-server'

type Server = ReturnType<typeof startOpenIdeaServer>
export type StructuralMatch = {
  range: OpenIdeaRange
  text: string
  lineText: string
  replacement: string | null
}
type StructuralFile = { path: string; matches: StructuralMatch[] }
type StructuralSummary = { limitHit: boolean; cancelled: boolean }
type StructuralEvent =
  | { type: 'file'; file: StructuralFile }
  | { type: 'done'; summary: StructuralSummary }
type StructuralScope =
  | { kind: 'project' }
  | { kind: 'directory'; path: string }
  | { kind: 'files'; paths: string[] }
type StructuralQuery = {
  language: string
  pattern: string
  replacement: string | null
  maxMatches: number
}

export function compareStructuralPositions(a: OpenIdeaPosition, b: OpenIdeaPosition): number {
  return a.line - b.line || a.col - b.col
}

export function structuralMatchKey(range: OpenIdeaRange): string {
  return JSON.stringify([range.start.line, range.start.col, range.end.line, range.end.col])
}

export function structuralMatchDigest(text: string): string {
  return createHash('sha256').update(text).digest('hex')
}

export async function searchOpenIdeaStructure(
  server: Server,
  scope: StructuralScope,
  query: StructuralQuery,
  onFile: (file: StructuralFile) => void,
  signal: AbortSignal = AbortSignal.timeout(25_000)
): Promise<StructuralSummary> {
  throwIfSignalAborted(signal)
  let summary: StructuralSummary | undefined
  const channel = server.outputChannel<StructuralEvent>((event) => {
    if (event.type === 'file' && !signal.aborted) {
      onFile(event.file)
    } else if (event.type === 'done') {
      summary = event.summary
    }
  })
  const cancel = () => {
    void server.invoke('cancel_request', { id: channel.id }, null).catch(() => {})
  }
  signal.addEventListener('abort', cancel, { once: true })
  try {
    await waitForPromiseWithSignal(
      server.invoke(
        'structural_search',
        {
          scope,
          query,
          request: channel.id,
          onEvent: { $channel: channel.id }
        },
        null
      ),
      signal
    )
    if (!summary || summary.cancelled) {
      throw new Error('Structural search did not finish.')
    }
    return summary
  } finally {
    signal.removeEventListener('abort', cancel)
    channel.dispose()
  }
}
