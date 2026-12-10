import { mkdir, realpath, rmdir, unlink } from 'node:fs/promises'
import { join } from 'node:path'
import '../../../filesystem/atomic-file-publication'
import { mergeDirectoryIntoLink } from '../../../filesystem/merged-directory-link'
import { resolveClaudeDefaultHome } from '../claude-profile-paths'
import {
  createClaudeProfileReport,
  runClaudeProfileSurface,
  warnClaudeProfile,
  type ClaudeProfileReport,
  type ClaudeProfileSurfaceOutcome
} from '../claude-profile-report'
import { lstatIfPresent, mergeClaudeProfilePromptHistory } from './claude-profile-prompt-history'

// Exclude `sessions`: its live-process registry belongs to each folder's daemon.
export const CLAUDE_PROFILE_HISTORY_DIRS = [
  'projects',
  'session-env',
  'file-history',
  'shell-snapshots',
  'todos',
  'paste-cache',
  'tasks',
  'plans',
  'transcripts'
] as const

/** Link the default home's `name` folder in place of the profile's, moving its entries there. */
export function mergeClaudeProfileDirectory(
  profile: string,
  home: string,
  name: string,
  platform: NodeJS.Platform,
  report: ClaudeProfileReport
): Promise<ClaudeProfileSurfaceOutcome> {
  return mergeDirectoryIntoLink({
    source: join(profile, name),
    destination: join(home, name),
    platform,
    onWarning: (error) => warnClaudeProfile(report, name, error)
  })
}

// Undo legacy session sharing; Claude recreates its per-folder process registry.
async function unlinkSharedSessions(
  profile: string,
  home: string
): Promise<ClaudeProfileSurfaceOutcome> {
  const source = join(profile, 'sessions')
  if (!(await lstatIfPresent(source))?.isSymbolicLink()) {
    return 'unchanged'
  }
  const [sourceReal, homeSessionsReal] = await Promise.all([
    realpath(source),
    realpath(join(home, 'sessions'))
  ])
  if (sourceReal !== homeSessionsReal) {
    return 'user-owned'
  }
  try {
    await unlink(source)
  } catch {
    // A Windows junction is removed as a directory.
    await rmdir(source)
  }
  return 'synced'
}

/** Call after profile ownership checks and creation on the execution host. */
export async function shareClaudeProfileHistory(args: {
  profileHome: string
  userHome: string
  /** The user's own CLAUDE_CONFIG_DIR; `~/.claude` when unset. */
  userConfigDir?: string
  platform?: NodeJS.Platform
}): Promise<ClaudeProfileReport> {
  const report = createClaudeProfileReport()
  const platform = args.platform ?? process.platform
  const defaultHome = resolveClaudeDefaultHome(args.userHome, args.userConfigDir)
  await mkdir(defaultHome, { recursive: true, mode: 0o700 })
  for (const name of CLAUDE_PROFILE_HISTORY_DIRS) {
    await runClaudeProfileSurface(report, name, () =>
      mergeClaudeProfileDirectory(args.profileHome, defaultHome, name, platform, report)
    )
  }
  await runClaudeProfileSurface(report, 'sessions', () =>
    unlinkSharedSessions(args.profileHome, defaultHome)
  )
  await runClaudeProfileSurface(report, 'history.jsonl', () =>
    mergeClaudeProfilePromptHistory(args.profileHome, defaultHome, platform, report)
  )
  return report
}
