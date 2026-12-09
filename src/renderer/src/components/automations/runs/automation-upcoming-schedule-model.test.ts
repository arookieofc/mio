import { describe, expect, it } from 'vitest'
import type { Automation } from '../../../../../shared/automations/automation-definition'
import { makeAutomation, makeAutomationListRow } from '../automations-page-fixtures'
import { buildAutomationUpcomingSchedule } from './automation-upcoming-schedule-model'

const NOW = Date.UTC(2026, 11, 8, 3, 0)

function daily(overrides: Partial<Automation>): Automation {
  return makeAutomation({
    timezone: 'UTC',
    rrule: 'FREQ=DAILY;BYHOUR=9;BYMINUTE=0',
    dtstart: 1,
    ...overrides
  })
}

describe('automation upcoming schedule model', () => {
  it('projects each automation over 5 or 7 local days', () => {
    const rows = [
      makeAutomationListRow({
        automation: daily({ id: 'daily', name: 'Daily triage' }),
        hostLabel: 'This computer'
      })
    ]

    const five = buildAutomationUpcomingSchedule({ rows, now: NOW, windowDays: 5 })
    const seven = buildAutomationUpcomingSchedule({ rows, now: NOW, windowDays: 7 })

    expect(five.total).toBe(5)
    expect(five.days).toHaveLength(5)
    expect(seven.total).toBe(7)
    expect(seven.days).toHaveLength(7)
    expect(seven.days[0].occurrences[0].at).toBe(Date.UTC(2026, 11, 8, 9, 0))
    expect(seven.days.at(-1)!.occurrences[0].at).toBe(Date.UTC(2026, 11, 14, 9, 0))
  })

  it('flags only slots where distinct automations share a minute', () => {
    const rows = [
      makeAutomationListRow({
        hostStableKey: 'host:desktop:self',
        automation: daily({ id: 'alpha', name: 'Alpha' })
      }),
      makeAutomationListRow({
        hostStableKey: 'host:ssh:build-box',
        hostLabel: 'build-box',
        automation: daily({ id: 'beta', name: 'Beta' })
      }),
      makeAutomationListRow({
        hostStableKey: 'host:desktop:self',
        automation: daily({ id: 'later', name: 'Later', rrule: 'FREQ=DAILY;BYHOUR=11;BYMINUTE=0' })
      })
    ]

    const schedule = buildAutomationUpcomingSchedule({ rows, now: NOW })

    expect(schedule.overlaps).toHaveLength(7)
    expect(schedule.overlaps[0].occurrences.map((occurrence) => occurrence.name).sort()).toEqual([
      'Alpha',
      'Beta'
    ])
    // A lone automation repeating is not an overlap.
    expect(
      schedule.overlaps.some((overlap) =>
        overlap.occurrences.every((occurrence) => occurrence.name === 'Later')
      )
    ).toBe(false)
  })

  it('separates paused, event-triggered, and unknown-host rules into quiet notes', () => {
    const rows = [
      makeAutomationListRow({
        automation: daily({ id: 'live', name: 'Live' })
      }),
      makeAutomationListRow({
        automation: daily({ id: 'paused', name: 'Paused', enabled: false })
      }),
      makeAutomationListRow({
        automation: daily({
          id: 'webhook',
          name: 'Webhook only',
          rrule: 'FREQ=DAILY;BYHOUR=0;BYMINUTE=0',
          dtstart: Date.UTC(9999, 0, 1)
        })
      }),
      makeAutomationListRow({
        catalogRef: { authority: { kind: 'desktop' }, selector: { kind: 'orphan' } },
        automation: daily({ id: 'orphan', name: 'Orphan rule' })
      })
    ]

    const schedule = buildAutomationUpcomingSchedule({ rows, now: NOW })

    expect(schedule.days.flatMap((day) => day.occurrences).map((item) => item.name)).toEqual(
      Array.from({ length: 7 }, () => 'Live')
    )
    expect(schedule.quiet.paused).toEqual(['Paused'])
    expect(schedule.quiet.eventTriggered).toEqual(['Webhook only'])
    expect(schedule.quiet.unknownHostRule).toEqual(['Orphan rule'])
  })
})
