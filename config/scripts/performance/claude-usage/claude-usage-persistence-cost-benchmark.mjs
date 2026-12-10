#!/usr/bin/env node
import { runClaudeUsagePersistenceBenchmark } from './claude-usage-persistence-benchmark-driver.mjs'

await runClaudeUsagePersistenceBenchmark({
  comparison: 'published',
  baselineRef: '8467877ed92aba2ef59737aebf461e9cab52c273',
  tempPrefix: 'mio-claude-persistence-cost-',
  purpose: 'Actual pinned Claude scanner, source-cache and durable report persistence costs.',
  baselineNotes:
    'Published B keeps source records in memory; sourceReadBytes=0 reflects that architecture. Its report contains those records.',
  attribution:
    'Merged-main source/report ownership is inherited; compare current to fixed main to isolate this PR, and published to current for the combined user-visible change.',
  entrypoint: import.meta.filename
})
