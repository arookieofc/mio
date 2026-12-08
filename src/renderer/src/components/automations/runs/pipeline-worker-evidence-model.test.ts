import { describe, expect, it } from 'vitest'
import type { AgentJournalRenderItem } from '../../../../../shared/agent-session/journal/agent-session-journal-types'
import {
  buildPipelineEvidenceEntries,
  filterPipelineEvidence,
  PIPELINE_EVIDENCE_PREVIEW_MAX,
  resolveActivePipelineEvidence
} from './pipeline-worker-evidence-model'

function item(
  id: string,
  observedAt: number,
  body: AgentJournalRenderItem['body']
): AgentJournalRenderItem {
  return { itemId: id, revision: 1, sequence: observedAt, observedAt, body }
}

const items: AgentJournalRenderItem[] = [
  item('before-start', 10, {
    kind: 'tool-call',
    name: 'Read',
    state: 'completed',
    input: { file_path: 'early.ts' }
  }),
  item('read', 20, {
    kind: 'tool-call',
    name: 'Read',
    state: 'completed',
    input: { file_path: 'src/a.ts' }
  }),
  item('shell', 30, {
    kind: 'tool-call',
    name: 'Bash',
    state: 'failed',
    input: { command: 'pnpm test' }
  }),
  item('diff', 40, {
    kind: 'diff',
    path: 'src/b.ts',
    patch: { head: '+ export {}', byteLength: 10, digest: 'd', truncated: false }
  }),
  item('approval', 50, {
    kind: 'approval',
    title: 'Run tests',
    detail: 'x'.repeat(PIPELINE_EVIDENCE_PREVIEW_MAX + 30),
    options: [],
    resolution: { state: 'pending', selectedOptionId: null, resolvedBy: null, resolvedAt: null }
  })
]

describe('buildPipelineEvidenceEntries', () => {
  it('orders newest first and drops rows outside the worker attempt', () => {
    const entries = buildPipelineEvidenceEntries(items, { startedAt: 15 })
    expect(entries.map((entry) => entry.id)).toEqual(['approval', 'diff', 'shell', 'read'])
    expect(entries.find((entry) => entry.id === 'shell')?.status).toBe('failed')
    expect(entries.find((entry) => entry.id === 'approval')?.kind).toBe('approval')
  })

  it('bounds approval detail and keeps the truncation marker', () => {
    const approval = buildPipelineEvidenceEntries(items, { startedAt: 15 }).find(
      (entry) => entry.id === 'approval'
    )
    expect(approval?.preview?.length).toBe(PIPELINE_EVIDENCE_PREVIEW_MAX + 1)
    expect(approval?.preview?.endsWith('…')).toBe(true)
  })

  it('audit scope keeps only file tools and diffs before the commit', () => {
    const entries = buildPipelineEvidenceEntries(items, { startedAt: 15, before: 45, audit: true })
    expect(entries.map((entry) => entry.id)).toEqual(['diff', 'read'])
  })
})

describe('filterPipelineEvidence', () => {
  const entries = buildPipelineEvidenceEntries(items, { startedAt: 0 })

  it('searches title, detail and preview case-insensitively', () => {
    expect(filterPipelineEvidence(entries, { query: 'A.TS' }).map((entry) => entry.id)).toEqual([
      'read'
    ])
    expect(filterPipelineEvidence(entries, { query: 'export' }).map((entry) => entry.id)).toEqual([
      'diff'
    ])
  })

  it('applies kind and status filters independently', () => {
    expect(filterPipelineEvidence(entries, { kind: 'diff' }).map((entry) => entry.id)).toEqual([
      'diff'
    ])
    expect(filterPipelineEvidence(entries, { status: 'failed' }).map((entry) => entry.id)).toEqual([
      'shell'
    ])
  })

  it('returns an empty selection when nothing matches', () => {
    const matches = filterPipelineEvidence(entries, { query: 'no-such-evidence' })
    expect(matches).toEqual([])
    expect(resolveActivePipelineEvidence(matches, 'read')).toBeNull()
  })

  it('never falls back to a stale first row when the active entry is filtered out', () => {
    const matches = filterPipelineEvidence(entries, { kind: 'diff' })
    expect(resolveActivePipelineEvidence(matches, 'shell')?.id).toBe('diff')
    expect(resolveActivePipelineEvidence([], 'shell')).toBeNull()
  })
})
