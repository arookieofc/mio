import { useMemo, useState, type JSX } from 'react'
import { CalendarClock, ChevronDown } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible'
import { cn } from '@/lib/class-names'
import { useIntlLocale, useTranslate } from '@/i18n/use-translate'
import { uiDateTimeFormat } from '@/i18n/ui-intl-formatters'
import type { AutomationListRow } from '../listing/automation-list-row-identity'
import { SegmentedControl } from '@/components/ui/segmented-control'
import {
  buildAutomationUpcomingSchedule,
  type AutomationUpcomingDay,
  type AutomationUpcomingOccurrence,
  type AutomationUpcomingWindow
} from './automation-upcoming-schedule-model'

const DAY_HEADING_OPTIONS: Intl.DateTimeFormatOptions = {
  weekday: 'short',
  month: 'short',
  day: 'numeric'
}
const TIME_OPTIONS: Intl.DateTimeFormatOptions = { hour: 'numeric', minute: '2-digit' }

function minuteSlot(at: number): number {
  return Math.floor(at / 60_000)
}

const DAY_PREVIEW_LIMIT = 6

/** Why: an hourly rule fills a day with rows; the preview shows the first few unless asked. */
function UpcomingScheduleDay({
  day,
  overlapSlots,
  dayLabel,
  timeFormat
}: {
  day: AutomationUpcomingDay
  overlapSlots: ReadonlySet<number>
  dayLabel: string
  timeFormat: Intl.DateTimeFormat
}): JSX.Element {
  const t = useTranslate()
  const [expanded, setExpanded] = useState(false)
  const hidden = day.occurrences.length - DAY_PREVIEW_LIMIT
  const visible = expanded ? day.occurrences : day.occurrences.slice(0, DAY_PREVIEW_LIMIT)
  const overlapTimes = [
    ...new Set(
      day.occurrences
        .filter((occurrence) => overlapSlots.has(minuteSlot(occurrence.at)))
        .map((occurrence) => timeFormat.format(occurrence.at))
    )
  ]
  return (
    <li className="min-w-0 border-b border-border/50 last:border-b-0">
      <div className="flex flex-wrap items-center justify-between gap-x-2 bg-muted/30 px-3 py-1">
        <span className="min-w-0 truncate text-xs font-medium">{dayLabel}</span>
        <span className="flex shrink-0 items-center gap-1.5">
          {overlapTimes.length > 0 ? (
            <Badge
              variant="referenceLabel"
              title={t(
                'automations.upcomingSchedule.overlapTitle',
                'Another automation starts in the same minute'
              )}
            >
              {t('automations.upcomingSchedule.dayOverlap', 'Overlap · {{times}}', {
                times: overlapTimes.join(', ')
              })}
            </Badge>
          ) : null}
          <span className="text-3xs text-muted-foreground tabular-nums">
            {t('automations.upcomingSchedule.dayCount', '{{count}} runs', {
              count: day.occurrences.length,
              defaultValue_one: '{{count}} run'
            })}
          </span>
        </span>
      </div>
      <ul className="divide-y divide-border/40">
        {visible.map((occurrence: AutomationUpcomingOccurrence) => (
          <li
            key={occurrence.key}
            className="flex min-w-0 items-baseline gap-2 px-3 py-1.5 text-xs transition-colors hover:bg-accent/40 motion-reduce:transition-none"
          >
            <time
              className="w-11 shrink-0 text-muted-foreground tabular-nums"
              dateTime={new Date(occurrence.at).toISOString()}
            >
              {timeFormat.format(occurrence.at)}
            </time>
            <span className="min-w-0 flex-1 truncate text-foreground" title={occurrence.name}>
              {occurrence.name}
            </span>
            {occurrence.hostLabel ? (
              <span className="hidden max-w-32 shrink-0 truncate text-3xs text-muted-foreground @md:inline">
                {occurrence.hostLabel}
              </span>
            ) : null}
            {overlapSlots.has(minuteSlot(occurrence.at)) ? (
              <Badge
                variant="referenceLabel"
                className="shrink-0"
                title={t(
                  'automations.upcomingSchedule.overlapTitle',
                  'Another automation starts in the same minute'
                )}
              >
                {t('automations.upcomingSchedule.overlap', 'Overlap')}
              </Badge>
            ) : null}
          </li>
        ))}
      </ul>
      {hidden > 0 ? (
        <button
          type="button"
          className="w-full px-3 py-1 text-start text-3xs text-muted-foreground outline-none transition-colors hover:bg-accent/50 hover:text-foreground motion-reduce:transition-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring"
          onClick={() => setExpanded((current) => !current)}
        >
          {expanded
            ? t('automations.upcomingSchedule.showFewer', 'Show fewer')
            : t('automations.upcomingSchedule.showMore', '+{{count}} more', { count: hidden })}
        </button>
      ) : null}
    </li>
  )
}

function QuietNote({
  rows,
  label
}: {
  rows: readonly string[]
  label: string
}): JSX.Element | null {
  if (rows.length === 0) {
    return null
  }
  return (
    <p className="wrap-break-word">
      <span className="font-medium text-foreground/70">{label}</span>
      <span className="text-muted-foreground">{rows.join(', ')}</span>
    </p>
  )
}

export function AutomationUpcomingSchedulePanel({
  rows,
  now,
  className
}: {
  rows: readonly AutomationListRow[]
  now: number
  className?: string
}): JSX.Element | null {
  const t = useTranslate()
  const intlLocale = useIntlLocale()
  const [windowDays, setWindowDays] = useState<AutomationUpcomingWindow>(7)
  const schedule = useMemo(
    () => buildAutomationUpcomingSchedule({ rows, now, windowDays }),
    [rows, now, windowDays]
  )
  const quietCount =
    schedule.quiet.paused.length +
    schedule.quiet.eventTriggered.length +
    schedule.quiet.unknownHostRule.length
  if (schedule.total === 0 && quietCount === 0) {
    return null
  }
  const overlapSlots = new Set(schedule.overlaps.map((overlap) => minuteSlot(overlap.at)))
  const dayFormat = uiDateTimeFormat(DAY_HEADING_OPTIONS, intlLocale)
  const timeFormat = uiDateTimeFormat(TIME_OPTIONS, intlLocale)
  return (
    <section
      className={cn(
        '@container overflow-hidden rounded-lg border border-border/70 bg-card text-card-foreground shadow-xs',
        className
      )}
      data-automation-upcoming-schedule=""
    >
      <Collapsible defaultOpen>
        <CollapsibleTrigger variant="row">
          <span className="flex w-full min-w-0 items-center gap-2 px-3">
            <span className="grid size-6 shrink-0 place-items-center rounded-md bg-muted text-muted-foreground">
              <CalendarClock aria-hidden="true" className="size-3.5" />
            </span>
            <span className="truncate">
              {t('automations.upcomingSchedule.title', 'Upcoming runs')}
            </span>
            <span className="shrink-0 rounded-full border border-border/60 px-1.5 py-px text-3xs font-normal text-muted-foreground tabular-nums">
              {t('automations.upcomingSchedule.count', '{{count}} in {{days}} days', {
                count: schedule.total,
                days: windowDays,
                defaultValue_one: '{{count}} in {{days}} days'
              })}
            </span>
            <ChevronDown
              aria-hidden="true"
              className="ms-auto size-3.5 shrink-0 text-muted-foreground transition-transform group-data-[state=open]:rotate-180 motion-reduce:transition-none"
            />
          </span>
        </CollapsibleTrigger>
        <CollapsibleContent>
          <div className="flex flex-wrap items-center justify-between gap-2 border-y border-border/60 bg-muted/20 px-3 py-2">
            <p className="min-w-0 flex-1 text-xs text-muted-foreground">
              {t(
                'automations.upcomingSchedule.hint',
                'Scheduled across every enabled automation on all hosts.'
              )}
            </p>
            <SegmentedControl
              ariaLabel={t('automations.upcomingSchedule.windowLabel', 'Schedule window')}
              value={windowDays === 5 ? '5' : '7'}
              onValueChange={(value) => setWindowDays(value === '5' ? 5 : 7)}
              size="xs"
              options={[
                { value: '5', label: t('automations.upcomingSchedule.window5', '5 days') },
                { value: '7', label: t('automations.upcomingSchedule.window7', '7 days') }
              ]}
            />
          </div>
          {schedule.days.length > 0 ? (
            <ol className="grid @xl:grid-cols-2 @xl:[&>li]:border-b-0 @xl:[&>li:nth-child(odd)]:border-e @xl:[&>li:nth-child(odd)]:border-border/50">
              {schedule.days.map((day) => (
                <UpcomingScheduleDay
                  key={day.dayStart}
                  day={day}
                  overlapSlots={overlapSlots}
                  dayLabel={dayFormat.format(day.dayStart)}
                  timeFormat={timeFormat}
                />
              ))}
            </ol>
          ) : (
            <p className="px-3 py-4 text-xs text-muted-foreground">
              {t(
                'automations.upcomingSchedule.empty',
                'No scheduled runs in the next {{days}} days.',
                { days: windowDays }
              )}
            </p>
          )}
          {quietCount > 0 ? (
            <div className="grid gap-1 border-t border-border/60 bg-muted/20 px-3 py-2 text-3xs text-muted-foreground">
              <QuietNote
                rows={schedule.quiet.paused}
                label={t('automations.upcomingSchedule.quietPausedLabel', 'Paused · ')}
              />
              <QuietNote
                rows={schedule.quiet.eventTriggered}
                label={t('automations.upcomingSchedule.quietEventTriggeredLabel', 'Event-only · ')}
              />
              <QuietNote
                rows={schedule.quiet.unknownHostRule}
                label={t(
                  'automations.upcomingSchedule.quietUnknownHostRuleLabel',
                  'No schedule · '
                )}
              />
            </div>
          ) : null}
        </CollapsibleContent>
      </Collapsible>
    </section>
  )
}
