import { rm } from 'node:fs/promises'
import { resetSessionParseCacheForTests } from '../../../../src/main/ai-vault/parse-cache/session-parse-cache-store'
import { SessionSearchEngine } from '../../../../src/main/ai-vault-search/query/session-search-engine'
import type {
  SessionSearchRequest,
  SessionSearchScope
} from '../../../../src/main/ai-vault-search/query/session-search-engine-types'
import type SyncDatabase from '../../../../src/main/sqlite/sync-database'
import { writeToolHeavyCorpus } from './session-search-tool-heavy-corpus'
import {
  indexSessionSearchBenchmarkCorpus,
  reportSessionSearchBenchmark,
  sessionSearchBenchmarkTiming as timing
} from './session-search-benchmark'

// Measure real-sized synthetic corpus only; never use real transcripts. Conversation queries filter one FTS table, so tool share determines postings discarded.
// Query benchmark sizes route ladder; this benchmark sizes corpus.

const WARMUP = 5

/** Conversation-shaped queries; every term is one the prose actually uses. */
const QUERIES = [
  'terminal reattach',
  'stale snapshot',
  'daemon cursor',
  'worktree index',
  'publish transaction',
  'relay daemon',
  'session cursor',
  'because stale',
  'terminal worktree',
  'index snapshot',
  'reattach cursor',
  'transaction relay',
  'snapshot session',
  'daemon publish',
  'worktree terminal',
  'cursor index',
  'stale relay',
  'session transaction',
  'publish snapshot',
  'reattach daemon'
]

// Bucket by observed engine route rather than intended ladder rung so unexpected routing remains visible.
function queries(): string[] {
  const run = (index: number, length: number): string =>
    Array.from({ length }, (_unused, step) => QUERIES[(index + step) % QUERIES.length]).join(' ')
  return [
    // Unquoted pairs use the current phrase/AND/OR retrieval ladder.
    ...QUERIES,
    // Quoted pairs sample phrase matching in the fourteen-word corpus.
    ...QUERIES.map((query) => `"${query}"`),
    // Longer quoted runs sample fallback routes; reports group by the observed route.
    ...QUERIES.map((_query, index) => `"${run(index, 4)}"`)
  ]
}

type Bucket = { samples: number[]; hits: number }

// Interleave both scopes on identical queries to share OS-cache warming instead of favoring second batch.
function scopeReport(db: SyncDatabase): Record<string, unknown> {
  const engine = new SessionSearchEngine(db)
  const scopes: SessionSearchScope[] = ['all', 'conversation']
  const requests: SessionSearchRequest[] = queries().map((query) => ({ query }))
  const buckets = new Map<string, Bucket>()
  for (let run = 0; run < WARMUP; run++) {
    for (const scope of scopes) {
      for (const request of requests) {
        engine.search({ ...request, scope })
      }
    }
  }
  for (const request of requests) {
    for (const scope of scopes) {
      const started = performance.now()
      const result = engine.search({ ...request, scope })
      const elapsed = performance.now() - started
      const key = `${result.planner.route}/${scope}`
      const bucket = buckets.get(key) ?? { samples: [], hits: 0 }
      bucket.samples.push(elapsed)
      bucket.hits += result.hits.length
      buckets.set(key, bucket)
    }
  }
  const report: Record<string, unknown> = {}
  for (const [key, bucket] of [...buckets].sort(([left], [right]) => left.localeCompare(right))) {
    report[key] = { ...timing(bucket.samples), samples: bucket.samples.length, hits: bucket.hits }
  }
  return report
}

/** Bytes the FTS table occupies, which is the cost the deleted second table saved. */
function indexBytes(db: SyncDatabase): Record<string, number> | { unavailable: string } {
  try {
    const sum = (where: string, ...values: string[]): number =>
      Number(
        (
          db
            .prepare(`SELECT COALESCE(SUM(pgsize),0) AS bytes FROM dbstat ${where}`)
            .get(...values) as { bytes: number }
        ).bytes
      )
    return { total: sum(''), messagesFts: sum('WHERE name LIKE ?', 'messages_fts%') }
  } catch {
    // dbstat is a compile-time option; the latency numbers stand without it.
    return { unavailable: 'no dbstat' }
  }
}

const corpus = await writeToolHeavyCorpus({
  targetBytes: Number(process.env.CORPUS_MB ?? 100) * 1024 * 1024,
  toolShare: Number(process.env.TOOL_SHARE ?? 0.9)
})
let report: string
resetSessionParseCacheForTests()
const indexed = await indexSessionSearchBenchmarkCorpus(corpus)
try {
  report = JSON.stringify(
    {
      corpus: {
        sessions: corpus.files.length,
        transcriptMb: Math.round((corpus.transcriptBytes / 1024 / 1024) * 100) / 100,
        toolShareOfMessageText:
          Math.round((corpus.toolBytes / (corpus.toolBytes + corpus.proseBytes)) * 1000) / 1000
      },
      indexBytes: indexBytes(indexed.db),
      route: scopeReport(indexed.db)
    },
    null,
    2
  )
} finally {
  indexed.release()
  await rm(corpus.root, { recursive: true, force: true })
}

await reportSessionSearchBenchmark(report)
