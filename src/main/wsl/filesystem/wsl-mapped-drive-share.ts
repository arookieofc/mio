/**
 * A drive letter mapped to a distro share (`net use W: \\wsl.localhost\Ubuntu`) names a WSL path
 * Mio only recognises in its UNC spelling. Windows resolves a mapped drive's root to its share.
 */
import { realpath } from 'node:fs'
import { normalizeRuntimePathForComparison } from '../../../shared/file-access/cross-platform-path'
import { parseWslUncPath } from '../../../shared/file-access/wsl-paths'
import {
  isWslMappedDriveLastKnownInWsl,
  rememberWslMappedDriveFailure,
  rememberWslMappedDriveRead,
  wslMappedDriveLastKnownShare
} from './wsl-mapped-drive-last-known'

const RESOLVE_TIMEOUT_MS = 2_000
const CACHE_TTL_MS = 60_000
export type WslMappedDriveShareDeps = {
  platform: NodeJS.Platform
  /** The drive root's final path; a mapped network drive answers with its UNC share. */
  realpathRoot: (root: string) => Promise<string>
  now: () => number
  timeoutMs: number
}

/** `settledAt` is null while the lookup is in flight; an in-flight lookup never expires. */
type CacheEntry = { settledAt: number | null; lookup: Promise<string | null> }

const cache = new Map<string, CacheEntry>()

const defaultDeps: WslMappedDriveShareDeps = {
  get platform() {
    return process.platform
  },
  // The native call asks Windows for the final path; the JS one keeps the drive letter.
  realpathRoot: (root) =>
    new Promise((resolve, reject) =>
      realpath.native(root, (error, real) => (error ? reject(error) : resolve(real)))
    ),
  now: Date.now,
  timeoutMs: RESOLVE_TIMEOUT_MS
}

/** The UNC share a drive letter maps into a distro, or null for any other drive. */
function resolveDriveShare(letter: string, deps: WslMappedDriveShareDeps): Promise<string | null> {
  const key = letter.toUpperCase()
  const cached = cache.get(key)
  const entry =
    cached && (cached.settledAt === null || deps.now() - cached.settledAt < CACHE_TTL_MS)
      ? cached
      : startDriveLookup(key, deps)
  let timer: ReturnType<typeof setTimeout> | undefined
  // A slow share (a cold distro boots its VM) answers null now; its late answer serves the next add.
  const timeout = new Promise<null>((resolve) => {
    timer = setTimeout(() => resolve(null), deps.timeoutMs)
  })
  return Promise.race([entry.lookup, timeout]).finally(() => clearTimeout(timer))
}

/** One lookup per drive: a hung share pins one fs thread, never one per add. */
function startDriveLookup(key: string, deps: WslMappedDriveShareDeps): CacheEntry {
  const entry: CacheEntry = { settledAt: null, lookup: Promise.resolve(null) }
  entry.lookup = deps.realpathRoot(`${key}:\\`).then(
    (real) => {
      entry.settledAt = deps.now()
      return rememberWslMappedDriveRead(key, real, deps.now())
    },
    () => {
      // Maps nowhere for now (no such drive, a disconnected share); the next add asks again.
      rememberWslMappedDriveFailure(key, deps.now())
      if (cache.get(key) === entry) {
        cache.delete(key)
      }
      return null
    }
  )
  cache.set(key, entry)
  return entry
}

/** What a drive letter maps to right now; `unverifiable` when Windows didn't answer in time. */
export type WslMappedDriveRead = { share: string | null } | 'unverifiable'

/**
 * The letter's last answer, classifying an unknown or stale letter with one bounded, cached
 * lookup. When that doesn't settle (or fails) and the letter was last known in WSL, that answer
 * of any age, so the caller's fresh read decides; null when nothing is known.
 */
export async function classifyWslMappedDrive(
  letter: string,
  deps: WslMappedDriveShareDeps = defaultDeps
): Promise<{ share: string | null } | null> {
  if (deps.platform !== 'win32' || !/^[A-Za-z]$/.test(letter)) {
    return { share: null }
  }
  // A minute, as the cache: a remap after that is classified again.
  const known = wslMappedDriveLastKnownShare(letter, CACHE_TTL_MS, deps.now())
  if (known) {
    return known
  }
  await resolveDriveShare(letter, deps)
  const settled = wslMappedDriveLastKnownShare(letter, CACHE_TTL_MS, deps.now())
  if (settled) {
    return settled
  }
  return isWslMappedDriveLastKnownInWsl(letter, deps.now())
    ? wslMappedDriveLastKnownShare(letter, Number.POSITIVE_INFINITY, deps.now())
    : null
}

/**
 * The drive still maps into `distro`, to the share the window showed when it was given one.
 * A drive may map a folder inside the distro; the share is that folder's UNC path.
 */
export function wslMappedDriveMatches(
  share: string | null,
  distro: string,
  expectedShare: string | undefined
): share is string {
  return (
    share !== null &&
    parseWslUncPath(share)?.distro.toLowerCase() === distro.toLowerCase() &&
    (expectedShare === undefined ||
      normalizeRuntimePathForComparison(share) === normalizeRuntimePathForComparison(expectedShare))
  )
}
