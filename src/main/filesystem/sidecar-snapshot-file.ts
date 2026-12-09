// Separate snapshots avoid rewriting all app state per scan; a lost snapshot only costs a rescan.
import { readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { runKeyedSerializedOperation } from '../../shared/concurrency/keyed-serialized-operations'
import {
  durableWriteTempPath,
  removeStaleDurableWriteTempFiles,
  writeFileDurable
} from './durable-file-write'

const queues = new Map<string, Promise<void>>()
const staleTempCleanups = new Map<string, Promise<void>>()
const STALE_TEMP_AGE_MS = 24 * 60 * 60 * 1000

export function sidecarSnapshotFile(snapshotDirectory: string, fileName: string): string {
  return join(snapshotDirectory, fileName)
}

/** Serialize tasks per sidecar so read-modify-write patch/prune cycles cannot interleave. */
export function withSidecarSnapshotQueue<T>(file: string, task: () => Promise<T>): Promise<T> {
  return runKeyedSerializedOperation(queues, file, task)
}

export async function readSidecarSnapshot(file: string): Promise<unknown> {
  try {
    return JSON.parse(await readFile(file, 'utf-8')) as unknown
  } catch {
    return null
  }
}

export async function writeSidecarSnapshot(file: string, payload: unknown): Promise<void> {
  let cleanup = staleTempCleanups.get(file)
  if (!cleanup) {
    cleanup = removeStaleDurableWriteTempFiles(file, { minimumAgeMs: STALE_TEMP_AGE_MS })
    staleTempCleanups.set(file, cleanup)
    void cleanup.then(() => {
      if (staleTempCleanups.get(file) === cleanup) {
        staleTempCleanups.delete(file)
      }
    })
  }
  await cleanup
  await writeFileDurable(durableWriteTempPath(file), file, JSON.stringify(payload))
}
