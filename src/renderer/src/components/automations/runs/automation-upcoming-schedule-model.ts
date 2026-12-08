import type { Automation } from '../../../../../shared/automations/automation-definition'
import { hasAutomationSchedule } from '../../../../../shared/automation-event-triggers'
import { onceDueAt } from '../../../../../shared/automation-once'
import { nextAutomationOccurrenceAfter } from '../../../../../shared/automations/scheduling/automation-schedule-occurrences'
import { automationScheduleCalendar } from '../../../../../shared/automations/scheduling/automation-schedule-calendar'
import type { AutomationListRow } from '../listing/automation-list-row-identity'

const DAY_MS = 24 * 60 * 60 * 1000
const MINUTE_MS = 60_000
/** A dense hourly rule over 7 days is 169 slots; cap runaway rules rather than freeze the panel. */
const MAX_OCCURRENCES_PER_AUTOMATION = 200

export type AutomationUpcomingWindow = 5 | 7

export type AutomationUpcomingOccurrence = {
  key: string
  /** Authority-qualified automation row so two hosts with the same automation id stay distinct. */
  rowKey: string
  at: number
  automationId: string
  name: string
  hostLabel: string
  hostKey: string
  timezone: string
}

export type AutomationUpcomingDay = {
  dayStart: number
  occurrences: AutomationUpcomingOccurrence[]
}

export type AutomationUpcomingOverlap = {
  at: number
  occurrences: AutomationUpcomingOccurrence[]
}

export type AutomationUpcomingSchedule = {
  days: AutomationUpcomingDay[]
  overlaps: AutomationUpcomingOverlap[]
  total: number
  quiet: {
    paused: string[]
    eventTriggered: string[]
    unknownHostRule: string[]
  }
}

export function automationScheduleHostKey(row: AutomationListRow): string {
  const authority = row.catalogRef?.authority
  const selector = row.catalogRef?.selector
  return [
    authority?.kind === 'runtime' ? `runtime:${authority.environmentId}` : 'desktop',
    selector?.kind ?? 'self'
  ].join(':')
}

function automationQuietKind(
  row: AutomationListRow
): keyof AutomationUpcomingSchedule['quiet'] | null {
  if (row.catalogRef?.selector.kind === 'orphan') {
    return 'unknownHostRule'
  }
  if (!row.automation.enabled) {
    return 'paused'
  }
  return hasAutomationSchedule(row.automation) || row.automation.once ? null : 'eventTriggered'
}

function occurrencesFor(automation: Automation, from: number, until: number): number[] {
  const due = onceDueAt(automation)
  if (due !== null) {
    return due > from && due <= until ? [due] : []
  }
  const occurrences: number[] = []
  let after = from
  for (let i = 0; i < MAX_OCCURRENCES_PER_AUTOMATION; i += 1) {
    const at = nextAutomationOccurrenceAfter(
      automation.rrule,
      automation.dtstart,
      after,
      automation.timezone
    )
    if (at > until) {
      break
    }
    occurrences.push(at)
    after = at
  }
  return occurrences
}

export function buildAutomationUpcomingSchedule({
  rows,
  now,
  windowDays = 7
}: {
  rows: readonly AutomationListRow[]
  now: number
  windowDays?: AutomationUpcomingWindow
}): AutomationUpcomingSchedule {
  const until = now + windowDays * DAY_MS
  const quiet: AutomationUpcomingSchedule['quiet'] = {
    paused: [],
    eventTriggered: [],
    unknownHostRule: []
  }
  const occurrences: AutomationUpcomingOccurrence[] = []
  for (const row of rows) {
    const kind = automationQuietKind(row)
    if (kind) {
      quiet[kind].push(row.automation.name)
      continue
    }
    let times: number[]
    try {
      times = occurrencesFor(row.automation, now, until)
    } catch {
      quiet.unknownHostRule.push(row.automation.name)
      continue
    }
    for (const at of times) {
      occurrences.push({
        key: `${row.key}:${at}`,
        rowKey: row.key,
        at,
        automationId: row.automation.id,
        name: row.automation.name,
        hostLabel: row.hostLabel,
        hostKey: automationScheduleHostKey(row),
        timezone: row.automation.timezone
      })
    }
  }
  occurrences.sort((left, right) => left.at - right.at || left.key.localeCompare(right.key))
  const calendar = automationScheduleCalendar(undefined)
  const days = new Map<number, AutomationUpcomingOccurrence[]>()
  const slots = new Map<number, AutomationUpcomingOccurrence[]>()
  for (const occurrence of occurrences) {
    // Why: the preview is one calendar, so days follow the reader's clock, not each automation's zone.
    const dayStart = calendar.startOfDay(occurrence.at)
    days.set(dayStart, [...(days.get(dayStart) ?? []), occurrence])
    const slot = Math.floor(occurrence.at / MINUTE_MS)
    slots.set(slot, [...(slots.get(slot) ?? []), occurrence])
  }
  return {
    days: [...days]
      .sort(([left], [right]) => left - right)
      .map(([dayStart, dayOccurrences]) => ({ dayStart, occurrences: dayOccurrences })),
    // Why: distinct automations in one minute may contend for the same workspace; one automation's repeats do not.
    overlaps: [...slots]
      .filter(([, slotOccurrences]) => new Set(slotOccurrences.map((item) => item.rowKey)).size > 1)
      .sort(([left], [right]) => left - right)
      .map(([slot, slotOccurrences]) => ({
        at: slot * MINUTE_MS,
        occurrences: slotOccurrences
      })),
    total: occurrences.length,
    quiet
  }
}
