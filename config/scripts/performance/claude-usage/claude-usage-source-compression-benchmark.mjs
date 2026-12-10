#!/usr/bin/env node
import { runClaudeUsagePersistenceBenchmark } from './claude-usage-persistence-benchmark-driver.mjs'

await runClaudeUsagePersistenceBenchmark({
  comparison: 'uncompressed',
  baselineRef: '4102ea91dce12a3ce11104dc89729132e8674f0b',
  tempPrefix: 'mio-claude-source-compression-',
  purpose:
    'Lossless Claude source compression: actual pinned scanner, cache and durable report persistence costs.',
  baselineNotes:
    'Uncompressed uses uncompressed B4102; current compresses its source sidecar with asynchronous gzip level 1. Both retain identical usage history.',
  attribution:
    'Main is fixed b44a5796; uncompressed is previously published B4102; current adds lossless source compression.',
  entrypoint: import.meta.filename
})
