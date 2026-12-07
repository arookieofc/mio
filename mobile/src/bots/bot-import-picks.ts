import type { BotImportCandidate, BotImportSource } from '../../../src/shared/bots/bot-import'

export type ImportPick = { source: BotImportSource; bot: BotImportCandidate }

export function pickKey(pick: ImportPick): string {
  return `${pick.source.app}:${pick.bot.agent}`
}
