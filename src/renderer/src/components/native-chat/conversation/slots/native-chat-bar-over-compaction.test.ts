import { describe, expect, it } from 'vitest'
import type { NativeChatMessage } from '../../../../../../shared/native-chat/native-chat-types'
import { buildNativeChatTranscriptSlots } from './native-chat-transcript-slots'

let clock = 0
const row = (
  id: string,
  role: NativeChatMessage['role'],
  text: string,
  presentation?: 'compaction'
): NativeChatMessage => ({
  id,
  role,
  source: 'transcript',
  timestamp: (clock += 1),
  blocks: [{ type: 'text', text, ...(presentation ? { presentation } : {}) }]
})

const prompt = (id: string) => row(id, 'user', 'Tidy up the date helpers.')
const compaction = (id: string) => row(id, 'system', 'Context compacted', 'compaction')
const reply = (id: string) => row(id, 'assistant', 'Done, six tests added.')

/** A turn keyed by its prompt's id draws its settled bar under that prompt; any other key draws
 *  it above the turn's first row. */
function slotsOf(
  messages: NativeChatMessage[],
  turnKeys: string[],
  { spacingScale = 1 }: { spacingScale?: number } = {}
) {
  const completedByTurn = Object.fromEntries(
    [...new Set(turnKeys)].map((turnKey) => [
      turnKey,
      { startedAt: 1, thinking: false, workedSeconds: 7 }
    ])
  )
  return buildNativeChatTranscriptSlots({
    messages,
    turnKeys,
    liveTurnKey: undefined,
    receipts: new Map(),
    turnStatuses: { active: null, completedByTurn },
    expandedTurnKeys: new Set(),
    isWorking: false,
    lifecycleWorking: false,
    typography: { lineHeightPx: 22, charsPerLine: 96, spacingScale }
  })
}

function barMeetsCompactionById(slots: ReturnType<typeof slotsOf>): Record<string, boolean> {
  return Object.fromEntries(
    slots.flatMap((slot) =>
      slot.kind === 'message' && slot.status !== undefined
        ? [[slot.message.id, slot.barMeetsCompaction === true]]
        : []
    )
  )
}

function estimateOf(slots: ReturnType<typeof slotsOf>, id: string): number {
  const slot = slots.find(
    (candidate) => candidate.kind === 'message' && candidate.message.id === id
  )
  return slot!.estimatedHeight
}

describe('a turn bar right above a compaction row', () => {
  it('meets the compaction row its turn draws right under it, not the agent words of another turn', () => {
    const messages = [prompt('p1'), compaction('c1'), prompt('p2'), reply('r2')]
    const slots = slotsOf(messages, ['p1', 'p1', 'p2', 'p2'])
    expect(barMeetsCompactionById(slots)).toEqual({ p1: true, p2: false })
  })

  it('meets nothing when the agent replies before compacting', () => {
    const slots = slotsOf([prompt('p1'), reply('r1'), compaction('c1')], ['p1', 'p1', 'p1'])
    expect(barMeetsCompactionById(slots)).toEqual({ p1: false })
  })

  it('meets every compaction when a chat compacts again and again', () => {
    const messages = [prompt('p1'), compaction('c1'), prompt('p2'), compaction('c2')]
    const slots = slotsOf(messages, ['p1', 'p1', 'p2', 'p2'])
    expect(barMeetsCompactionById(slots)).toEqual({ p1: true, p2: true })
  })

  it('meets its own compaction row in a turn the agent opened, but the bar above that turn does not', () => {
    // The agent compacted on its own after p1's turn: its bar draws above its compaction row,
    // so what follows p1's bar is that bar, not the compaction row.
    const slots = slotsOf([prompt('p1'), compaction('c1'), reply('r1')], ['p1', 'auto', 'auto'])
    expect(barMeetsCompactionById(slots)).toEqual({ p1: false, c1: true })
  })

  it("shortens the bar row's estimate by the bar's 8px overhang, scaled with spacing", () => {
    const turnKeys = ['p1', 'p1']
    const plainNote = row('c1', 'system', 'Context compacted')
    for (const [spacingScale, pull] of [
      [1, 8],
      [1.5, 12]
    ]) {
      const pulled = estimateOf(
        slotsOf([prompt('p1'), compaction('c1')], turnKeys, { spacingScale }),
        'p1'
      )
      const whole = estimateOf(slotsOf([prompt('p1'), plainNote], turnKeys, { spacingScale }), 'p1')
      expect(whole - pulled).toBe(pull)
    }
  })
})
