// Claude's sign-in folder for a bot, made its own git repo so Claude keys its servers to it even
// under a home kept in git, and mirroring the bot's servers.
import { BotFailureError } from '../../shared/bots/bot-failure-copy'
import { access, mkdir } from 'node:fs/promises'
import { join } from 'node:path'
import { runProcess } from '@mio/process-host'
import type { BotToolServer } from '../../shared/bot-tools'
import { runBotToolsCli, type BotToolsCli } from './bot-tools-host'
import {
  claudeMirrorArgs,
  claudeMirrorChanges,
  claudeUnmirrorArgs,
  readClaudeMirror
} from './bot-tools-claude'

export async function claudeSignInFolder(
  cli: BotToolsCli,
  allServers: readonly BotToolServer[]
): Promise<string> {
  // A tool with saved values goes through the relay and never signs in, so Claude's config never holds it.
  const servers = allServers.filter((server) => !('url' in server && server.credential))
  const folder = cli.signInFolder
  await mkdir(folder, { recursive: true })
  if (
    !(await access(join(folder, '.git')).then(
      () => true,
      () => false
    ))
  ) {
    const made = await runProcess({ program: 'git', args: ['init', '-q'], cwd: folder })
    if (made.code !== 0) {
      throw new BotFailureError('toolSignInFolderFailed', {
        detail: made.stderr.trim() || 'git init failed'
      })
    }
  }
  const mirror = await readClaudeMirror(cli.accountHome, folder)
  for (const name of Object.keys(mirror)) {
    if (!servers.some((server) => server.name === name)) {
      await runBotToolsCli(cli, claudeUnmirrorArgs(name), folder)
    }
  }
  const changes = claudeMirrorChanges(mirror, servers)
  for (const server of changes) {
    await runBotToolsCli(cli, claudeUnmirrorArgs(server.name), folder)
    const added = await runBotToolsCli(cli, claudeMirrorArgs(server), folder)
    if (added.code !== 0) {
      throw new BotFailureError('toolClaudePrepareFailed', { name: server.name })
    }
  }
  return folder
}
