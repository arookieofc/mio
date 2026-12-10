/**
 * A repo saved under a mapped drive usually runs Git for Windows, so its linked worktrees' links
 * (`.git` files, `.git/worktrees/<name>/gitdir`) hold `W:/…` paths. The host's Linux Git can't
 * follow those, and its `git worktree prune` would delete their records, so such a repo stays here
 * (the opposite of wsl-drive-project-windows-git's `wsl-authored-worktrees`). Fails closed: only a
 * folder with no Git at all passes without reading its records.
 */
import type { Repo } from '../../../../shared/repository/repo-types'
import {
  toWslDistroUncPath,
  wslMappedDriveOf,
  type WslMappedDrive
} from '../../../../shared/wsl-move/wsl-mapped-drive-paths'
import { isLocalWslMoveRow } from '../quiescence/wsl-move-scope-guard'
import type { WslMoveScopeRefusal } from './wsl-move-scope'

export type WslMoveWindowsGitVerdict =
  | 'ok'
  /** Worktree records (live or stale) whose links Git for Windows wrote. */
  | 'windows-git-worktrees'
  /** Its own `.git` file names a Windows path: a Git for Windows worktree or `--separate-git-dir`. */
  | 'windows-git-dir'

// Long enough for a cold distro share; a repo whose records don't answer by then stays here.
const GIT_RECORDS_TIMEOUT_MS = 5_000

/** Stops waiting at the timeout, and aborts the reads that support it; a hung stat is left. */
async function verdictWithin(
  check: (signal: AbortSignal) => Promise<WslMoveWindowsGitVerdict>,
  timeoutMs: number
): Promise<WslMoveWindowsGitVerdict | 'git-unreadable'> {
  const controller = new AbortController()
  let timer: ReturnType<typeof setTimeout> | undefined
  const timeout = new Promise<'git-unreadable'>((done) => {
    timer = setTimeout(() => {
      controller.abort()
      done('git-unreadable')
    }, timeoutMs)
  })
  const verdict = check(controller.signal).catch((): 'git-unreadable' => 'git-unreadable')
  return Promise.race([verdict, timeout]).finally(() => clearTimeout(timer))
}

/** The local mapped-drive repos the host's Git can't take, each with why; read via the share. */
export async function findWindowsGitRefusals(
  repos: readonly Repo[],
  distro: string,
  mappedDrives: readonly WslMappedDrive[],
  check: (
    readablePath: string,
    distro: string,
    signal: AbortSignal
  ) => Promise<WslMoveWindowsGitVerdict>,
  timeoutMs = GIT_RECORDS_TIMEOUT_MS
): Promise<Map<string, WslMoveScopeRefusal>> {
  const onMappedDrive = repos.filter(
    (repo) => isLocalWslMoveRow(repo) && wslMappedDriveOf(repo.path, mappedDrives) !== null
  )
  const verdicts = await Promise.all(
    onMappedDrive.map(async (repo) => {
      const sharePath = toWslDistroUncPath(repo.path, mappedDrives)
      return [
        repo.id,
        await verdictWithin((signal) => check(sharePath, distro, signal), timeoutMs)
      ] as const
    })
  )
  const refusals = new Map<string, WslMoveScopeRefusal>()
  for (const [id, verdict] of verdicts) {
    if (verdict !== 'ok') {
      refusals.set(id, verdict)
    }
  }
  return refusals
}
