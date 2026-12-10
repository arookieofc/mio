import { describe, expect, it } from 'vitest'
import { parseBotMemoryFacts } from '../../../../../shared/bot-memory-lines'
import { botItemActivity } from '../../../../../shared/bots/bot-item-activity'
import type { BotItemEvent } from '../../../../../shared/bots/bot-items'
import { filterBotCollaboration } from '../../bots/bot-collaboration-filter-model'
import { filterBotMemory } from './bot-memory-filter-model'

const facts = parseBotMemoryFacts(
  '# Memory\r\n- 2026-11-07 Use café deploy notes · from: Slack, Dana\r\n- Deploy staging on Tuesdays'
)
const topics = ['deploy-checklist.md', 'support.md']

describe('filterBotMemory', () => {
  it('counts only query matches across facts and topic filenames while keeping fact identities', () => {
    expect(filterBotMemory({ facts, topics, query: '  DePLOY ', filter: 'attributed' })).toEqual({
      facts: [
        { line: 1, date: '2026-11-07', text: 'Use café deploy notes', source: 'Slack, Dana' }
      ],
      topics: [],
      counts: { all: 3, attributed: 1, unattributed: 1, topics: 1 }
    })
  })

  it('matches Unicode words and source labels together and reads filenames without inventing facts', () => {
    expect(
      filterBotMemory({ facts, topics, query: 'CAFE\u0301 Dana', filter: 'all' }).facts.map(
        ({ line }) => line
      )
    ).toEqual([1])
    expect(filterBotMemory({ facts, topics, query: 'checklist', filter: 'topics' })).toEqual({
      facts: [],
      topics: ['deploy-checklist.md'],
      counts: { all: 1, attributed: 0, unattributed: 0, topics: 1 }
    })
  })
})

it('counts the same activity row in Files and Questions when a waiting question has a file', () => {
  const event: BotItemEvent = {
    id: 'release-question',
    at: 1,
    kind: 'commented',
    actor: { kind: 'bot', botId: 'release', chatId: 'staging' },
    data: {
      text: 'Confirm the release?',
      images: [{ path: '/tmp/staging.png', name: 'staging.png', bytes: 24 }]
    }
  }
  const entries = botItemActivity(
    {
      links: [],
      question: { eventId: event.id, text: 'Confirm the release?' },
      status: 'needs_you'
    },
    [
      event,
      {
        id: 'owner-comment',
        at: 2,
        kind: 'commented',
        actor: { kind: 'owner' },
        data: { text: 'What is next?' }
      }
    ]
  )
  const files = filterBotCollaboration(entries, 'files', null)
  expect(files.counts).toEqual({ all: 2, handoffs: 0, questions: 1, results: 0, files: 1 })
  expect(files.rows.map(({ key }) => key)).toEqual(['release-question'])
  expect(filterBotCollaboration(entries, 'questions', null).rows).toEqual(files.rows)
})
