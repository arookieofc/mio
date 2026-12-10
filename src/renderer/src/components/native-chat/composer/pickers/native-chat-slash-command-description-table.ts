import { translate } from '@/i18n/i18n'
import type { SlashCommandDescriptionCopy } from './native-chat-slash-command-descriptions'

export type SlashCommandDescriptionEntry = readonly [
  command: string,
  description: string,
  translationKey: string
]

export function slashCommandDescriptionTable(
  entries: readonly SlashCommandDescriptionEntry[]
): SlashCommandDescriptionCopy {
  const table: SlashCommandDescriptionCopy = {}
  for (const [command, description, translationKey] of entries) {
    const byDescription = table[command] ?? {}
    byDescription[description] = () =>
      translate(`components.native-chat.slashCommandDescriptions.${translationKey}`, description)
    table[command] = byDescription
  }
  return table
}
