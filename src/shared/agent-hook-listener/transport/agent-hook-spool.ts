import { createHash } from 'node:crypto'
import { open, readdir, readFile, stat, unlink } from 'node:fs/promises'
import { join } from 'node:path'

export const AGENT_HOOK_SPOOL_MAX_FILES = 1024
export const AGENT_HOOK_SPOOL_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000
/** Beside the endpoint file; POSIX hooks keep one packed metadata header per pane in it. */
export const AGENT_HOOK_METADATA_CACHE_DIR = 'hook-metadata'

export type SpoolRecord = {
  paneKey: string
  tabId?: string
  worktreeId?: string
  env?: string
  version?: string
  launchToken?: string
  hookEventName?: string
  source: string
  payload: unknown
  receivedAt: number
  [key: string]: unknown
}

/** Restore the HTTP listener body shape from a shell-written spool record. */
export function buildSpoolHookBody(record: SpoolRecord): Record<string, unknown> {
  return {
    paneKey: record.paneKey,
    tabId: record.tabId,
    worktreeId: record.worktreeId,
    env: record.env,
    version: record.version,
    launchToken: record.launchToken,
    hookEventName: record.hookEventName,
    agentProcess: record.agentProcess,
    tmuxPane: record.tmuxPane,
    opencodeMajor: record.opencodeMajor,
    opencodeTui: record.opencodeTui,
    opencodeSharedServer: record.opencodeSharedServer,
    payload: record.payload
  }
}

export function launchTokenHash(token: string | undefined): string | null {
  return token?.trim() ? createHash('sha256').update(token.trim()).digest('hex') : null
}

/** Consume through complete newlines only; a writer may still be finishing the trailing record. */
export async function readSpoolFile(
  path: string,
  now = Date.now()
): Promise<{ records: SpoolRecord[]; consumed: number }> {
  let bytes: Buffer
  try {
    bytes = await readFile(path)
  } catch {
    return { records: [], consumed: 0 }
  }
  const records: SpoolRecord[] = []
  let consumed = 0
  let start = 0
  // Native indexOf avoids an interpreted byte scan during startup replay.
  for (;;) {
    const end = bytes.indexOf(0x0a, start)
    // Leave a partial trailing record for its append writer.
    if (end === -1) {
      break
    }
    const lineBytes = bytes.subarray(start, end)
    consumed = end + 1
    start = end + 1
    if (lineBytes.length === 0) {
      continue
    }
    try {
      const value = JSON.parse(lineBytes.toString('utf8')) as Partial<SpoolRecord>
      if (
        typeof value.paneKey === 'string' &&
        typeof value.source === 'string' &&
        value.payload !== undefined &&
        typeof value.receivedAt === 'number' &&
        value.receivedAt >= now - AGENT_HOOK_SPOOL_MAX_AGE_MS
      ) {
        records.push(value as SpoolRecord)
      }
    } catch {
      // Torn lines are discarded while later complete lines remain replayable.
    }
  }
  return { records, consumed }
}

export type SpoolDrainOptions = {
  endpointDir: string
  getPersistedLaunchTokenHash: (paneKey: string) => string | undefined
  ingest: (record: SpoolRecord) => Promise<void> | void
  now?: number
}

/** Drain JSONL files in place; never replace or unlink an inode held by a hook writer. */
async function spoolCandidates(
  endpointDir: string
): Promise<{ path: string; mtimeMs: number }[]> {
  const spoolDir = join(endpointDir, 'spool')
  let names: string[]
  try {
    names = await readdir(spoolDir)
  } catch {
    return []
  }
  const entries = await Promise.all(
    names.map(async (name) => {
      const path = join(spoolDir, name)
      try {
        const fileStat = await stat(path)
        // Retain empty files for append handles but exclude them from the bounded replay candidate set.
        return fileStat.isFile() && fileStat.size > 0 ? { path, mtimeMs: fileStat.mtimeMs } : null
      } catch {
        return null
      }
    })
  )
  return entries
    .filter((entry): entry is { path: string; mtimeMs: number } => entry !== null)
    .sort((a, b) => a.mtimeMs - b.mtimeMs)
    .slice(0, AGENT_HOOK_SPOOL_MAX_FILES)
}

async function consumeSpoolPrefix(path: string, consumed: number): Promise<void> {
  try {
    const handle = await open(path, 'r+')
    try {
      // Keep the inode so a concurrent append handle cannot silently orphan writes.
      const size = (await handle.stat()).size
      if (size > consumed) {
        // Preserve appends made since the read by shifting the unread tail before truncation.
        const tail = Buffer.alloc(size - consumed)
        await handle.read(tail, 0, tail.length, consumed)
        await handle.write(tail, 0, tail.length, 0)
        await handle.truncate(tail.length)
      } else {
        await handle.truncate(0)
      }
    } finally {
      await handle.close()
    }
  } catch {
    // A concurrently removed or inaccessible file is harmless; the next launch retries it.
  }
}

function matchesLaunchToken(
  record: SpoolRecord,
  options: Pick<SpoolDrainOptions, 'getPersistedLaunchTokenHash'>
): boolean {
  const expected = options.getPersistedLaunchTokenHash(record.paneKey)
  return !expected || launchTokenHash(record.launchToken) === expected
}

// Age is since the hook last wrote the file; pruning a live pane's file only costs it one repack.
async function pruneHookMetadataCache(endpointDir: string, now: number): Promise<void> {
  const dir = join(endpointDir, AGENT_HOOK_METADATA_CACHE_DIR)
  let names: string[]
  try {
    names = await readdir(dir)
  } catch {
    return
  }
  await Promise.all(
    names.map(async (name) => {
      const path = join(dir, name)
      try {
        if ((await stat(path)).mtimeMs < now - AGENT_HOOK_SPOOL_MAX_AGE_MS) {
          await unlink(path)
        }
      } catch {
        // A hook may have replaced or removed the file meanwhile.
      }
    })
  )
}

/** Await each admission before consuming a file so owner probes preserve replay order and retry. */
export async function drainAgentHookSpoolAsync(options: SpoolDrainOptions): Promise<number> {
  const now = options.now ?? Date.now()
  await pruneHookMetadataCache(options.endpointDir, now)
  let drained = 0
  for (const candidate of await spoolCandidates(options.endpointDir)) {
    const { records, consumed } = await readSpoolFile(candidate.path, now)
    for (const record of records) {
      if (matchesLaunchToken(record, options)) {
        await options.ingest({ ...record, isReplay: true })
        drained += 1
      }
    }
    await consumeSpoolPrefix(candidate.path, consumed)
  }
  return drained
}
