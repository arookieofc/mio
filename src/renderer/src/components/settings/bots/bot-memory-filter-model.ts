import type { BotMemoryFact } from '../../../../../shared/bot-memory-lines'

export const BOT_MEMORY_FILTERS = ['all', 'attributed', 'unattributed', 'topics'] as const
export type BotMemoryFilter = (typeof BOT_MEMORY_FILTERS)[number]

export function filterBotMemory({
  facts,
  topics,
  query,
  filter
}: {
  facts: readonly BotMemoryFact[]
  topics: readonly string[]
  query: string
  filter: BotMemoryFilter
}): { facts: BotMemoryFact[]; topics: string[]; counts: Record<BotMemoryFilter, number> } {
  const terms = query.normalize('NFC').toLowerCase().split(/\s+/).filter(Boolean)
  const matches = (value: string): boolean => {
    const searchable = value.normalize('NFC').toLowerCase()
    return terms.every((term) => searchable.includes(term))
  }
  const counts = { all: 0, attributed: 0, unattributed: 0, topics: 0 }
  const visibleFacts = facts.filter((fact) => {
    if (!matches([fact.text, fact.source, fact.date].join(' '))) {
      return false
    }
    const source = fact.source ? 'attributed' : 'unattributed'
    counts[source]++
    counts.all++
    return filter === 'all' || filter === source
  })
  const visibleTopics = topics.filter((name) => {
    if (!matches(name)) {
      return false
    }
    counts.topics++
    counts.all++
    return filter === 'all' || filter === 'topics'
  })
  return { facts: visibleFacts, topics: visibleTopics, counts }
}
