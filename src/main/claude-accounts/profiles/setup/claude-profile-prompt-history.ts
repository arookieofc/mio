import type { BigIntStats, Stats } from 'node:fs'
import {
  appendFile,
  link,
  lstat,
  open,
  readFile,
  readdir,
  realpath,
  stat,
  symlink,
  unlink,
  writeFile
} from 'node:fs/promises'
import { join } from 'node:path'
import { isDefinitiveAbsence } from '../../../../shared/errors/definitive-filesystem-absence'
import { writeFileAtomically } from '../../../filesystem/atomic-file-publication'
import { renameFileWithWindowsRetryAsync } from '../../../../shared/file-write/windows-retry-file-operations'
import { MERGE_PENDING_SUFFIX } from '../../../filesystem/merged-directory-link'
import {
  ClaudeProfileSurfaceError,
  warnClaudeProfile,
  type ClaudeProfileReport,
  type ClaudeProfileSurfaceOutcome
} from '../claude-profile-report'

const HISTORY = 'history.jsonl'
const PENDING = `${HISTORY}${MERGE_PENDING_SUFFIX}`
// Track Windows hardlink identity to detect replacement of the shared file.
const LINK_RECORD = `${HISTORY}.mio-profile-link`

export async function lstatIfPresent(file: string): Promise<Stats | undefined> {
  try {
    return await lstat(file)
  } catch (error) {
    if (!isDefinitiveAbsence(error)) {
      throw error
    }
    return undefined
  }
}

async function appendHistory(destination: string, lines: string[]): Promise<void> {
  if (lines.length === 0) {
    return
  }
  const size = (await stat(destination)).size
  let separator = false
  if (size > 0) {
    const handle = await open(destination, 'r')
    try {
      const tail = Buffer.alloc(1)
      await handle.read(tail, 0, 1, size - 1)
      separator = tail[0] !== 10
    } finally {
      await handle.close()
    }
  }
  // Terminate records so Claude's next append starts on its own line.
  await appendFile(destination, `${separator ? '\n' : ''}${lines.join('\n')}\n`)
}

// Retain the renamed file until a later drain finds no appends from handles opened before the swap.
async function drainHistory(
  pending: string,
  destination: string,
  shared: Set<string>
): Promise<void> {
  const content = await readFile(pending)
  const cursor = `${pending}.offset`
  let offset = 0
  let saved = false
  try {
    const stored = Number(await readFile(cursor, 'utf8'))
    if (Number.isSafeInteger(stored) && stored >= 0 && stored <= content.length) {
      offset = stored
      saved = true
    }
  } catch (error) {
    if (!isDefinitiveAbsence(error)) {
      throw error
    }
  }
  if (saved && offset === content.length) {
    // Delete the cursor first so an interrupted cleanup safely replays deduplicated lines.
    await unlink(cursor)
    await unlink(pending)
    return
  }
  // CLI rewrites can replay shared lines; append only missing ones.
  const lines = content
    .subarray(offset)
    .toString('utf8')
    .split('\n')
    .filter((line) => line !== '' && !shared.has(line))
  await appendHistory(destination, lines)
  for (const line of lines) {
    shared.add(line)
  }
  // Advance after append so interrupted drains replay safely through deduplication.
  await writeFile(cursor, `${content.length}\n`, { mode: 0o600 })
}

function pendingGeneration(name: string): number | null {
  if (name === PENDING) {
    return 0
  }
  const suffix = name.slice(PENDING.length + 1)
  return name.startsWith(`${PENDING}-`) && /^\d+$/.test(suffix) ? Number(suffix) : null
}

async function nextFreePath(base: string): Promise<string> {
  for (let generation = 0; ; generation++) {
    const candidate = generation === 0 ? base : `${base}-${generation}`
    if (!(await lstatIfPresent(candidate))) {
      return candidate
    }
  }
}

function fileIdentity(stats: BigIntStats): string {
  return `${stats.dev}:${stats.ino}`
}

export function crossFilesystem(): ClaudeProfileSurfaceError {
  return new ClaudeProfileSurfaceError(
    'cross-filesystem',
    'History stays private across filesystems'
  )
}

// Treating an unreadable record as absent could restore history the user deleted.
async function readLinkRecord(profile: string): Promise<string | null> {
  try {
    return (await readFile(join(profile, LINK_RECORD), 'utf8')).trim()
  } catch (error) {
    if (isDefinitiveAbsence(error)) {
      return null
    }
    throw new ClaudeProfileSurfaceError(
      'unreadable',
      `Prompt history link record: ${String(error)}`
    )
  }
}

/** Use a same-volume hardlink on Windows to avoid requiring symlink privileges. */
export async function mergeClaudeProfilePromptHistory(
  profile: string,
  home: string,
  platform: NodeJS.Platform,
  report: ClaudeProfileReport
): Promise<ClaudeProfileSurfaceOutcome> {
  const source = join(profile, HISTORY)
  const destination = join(home, HISTORY)
  if (!(await lstatIfPresent(destination))) {
    await writeFile(destination, '', { flag: 'wx', mode: 0o600 })
  }
  const shared = new Set((await readFile(destination, 'utf8')).split('\n'))
  const pendings: { name: string; generation: number }[] = []
  for (const item of await readdir(profile, { withFileTypes: true })) {
    const generation = pendingGeneration(item.name)
    if (item.isFile() && generation !== null) {
      pendings.push({ name: item.name, generation })
    }
  }
  // Directory enumeration order does not preserve prompt chronology.
  pendings.sort((left, right) => left.generation - right.generation)
  // Check volumes before draining to keep prompts private when linking is refused.
  if (platform === 'win32' && pendings.length > 0) {
    const [profileStat, destinationStat] = await Promise.all([stat(profile), stat(destination)])
    if (profileStat.dev !== destinationStat.dev) {
      throw crossFilesystem()
    }
  }
  for (const { name } of pendings) {
    try {
      await drainHistory(join(profile, name), destination, shared)
    } catch (error) {
      // A failed drain must not prevent linking the profile.
      warnClaudeProfile(report, HISTORY, error)
    }
  }
  const current = await lstatIfPresent(source)
  if (current?.isSymbolicLink()) {
    const [sourceReal, destinationReal] = await Promise.all([
      realpath(source),
      realpath(destination)
    ])
    return sourceReal === destinationReal ? 'unchanged' : 'user-owned'
  }
  if (current && !current.isFile()) {
    return 'user-owned'
  }
  const record = join(profile, LINK_RECORD)
  let sharedIdentity: string | undefined
  let replaced = false
  if (platform === 'win32') {
    sharedIdentity = fileIdentity(await stat(destination, { bigint: true }))
    const identity = current
      ? fileIdentity(await lstat(source, { bigint: true }))
      : undefined
    if (identity === sharedIdentity) {
      if ((await readLinkRecord(profile)) !== sharedIdentity) {
        writeFileAtomically(record, `${sharedIdentity}\n`, { mode: 0o600 })
      }
      return 'unchanged'
    }
    const [profileStat, destinationStat] = await Promise.all([stat(profile), stat(destination)])
    if (profileStat.dev !== destinationStat.dev) {
      throw crossFilesystem()
    }
    // A replaced shared file must not regain deleted history from the old hardlink.
    replaced = identity !== undefined && identity === (await readLinkRecord(profile))
  }
  let aside: string | undefined
  if (current) {
    aside = await nextFreePath(
      join(profile, replaced ? `${HISTORY}.mio-profile-conflict` : PENDING)
    )
    await renameFileWithWindowsRetryAsync(source, aside)
  }
  try {
    if (sharedIdentity === undefined) {
      await symlink(destination, source)
    } else {
      await link(destination, source)
      try {
        writeFileAtomically(record, `${sharedIdentity}\n`, { mode: 0o600 })
      } catch (error) {
        // Without the record, a later replacement could restore deleted history.
        await unlink(source)
        throw error
      }
    }
  } catch (error) {
    if (aside && !(await lstatIfPresent(source))) {
      await renameFileWithWindowsRetryAsync(aside, source)
    }
    throw new ClaudeProfileSurfaceError('link-failed', String(error))
  }
  if (aside && replaced) {
    const detail = `Shared prompt history was replaced; the old copy is kept at ${aside}`
    warnClaudeProfile(report, HISTORY, new ClaudeProfileSurfaceError('retained-conflict', detail))
  } else if (aside) {
    await drainHistory(aside, destination, shared)
  }
  return 'linked'
}
