import { defineFixture } from '../../../component-fixtures/component-fixture'
import type { AutomationListRow } from '../listing/automation-list-row-identity'
import { makeAutomation, makeAutomationListRow } from '../automations-page-fixtures'
import { AutomationUpcomingSchedulePanel } from './AutomationUpcomingSchedulePanel'

const NOW = Date.UTC(2026, 11, 8, 2, 0)
const DESKTOP_REF = { authority: { kind: 'desktop' }, selector: { kind: 'self' } } as const
const SSH_REF = {
  authority: { kind: 'desktop' },
  selector: { kind: 'ssh', targetId: 'build-box' }
} as const

const rows: AutomationListRow[] = [
  makeAutomationListRow({
    catalogRef: DESKTOP_REF,
    hostLabel: 'This computer',
    automation: makeAutomation({
      id: 'hourly',
      name: 'Hourly inbox sweep',
      rrule: 'FREQ=HOURLY;BYMINUTE=0',
      dtstart: 1
    })
  }),
  makeAutomationListRow({
    catalogRef: SSH_REF,
    hostLabel: 'build-box',
    automation: makeAutomation({
      id: 'nightly',
      name: 'Nightly release triage',
      rrule: 'FREQ=DAILY;BYHOUR=2;BYMINUTE=0',
      dtstart: 1
    })
  }),
  makeAutomationListRow({
    catalogRef: DESKTOP_REF,
    hostLabel: 'This computer',
    automation: makeAutomation({
      id: 'clash',
      name: 'Weekly flaky-test report',
      rrule: 'FREQ=DAILY;BYHOUR=2;BYMINUTE=0',
      dtstart: 1
    })
  }),
  makeAutomationListRow({
    catalogRef: DESKTOP_REF,
    hostLabel: 'This computer',
    automation: makeAutomation({ id: 'paused', name: 'Paused quarterly audit', enabled: false })
  }),
  makeAutomationListRow({
    catalogRef: DESKTOP_REF,
    hostLabel: 'This computer',
    automation: makeAutomation({
      id: 'webhook',
      name: 'On pull request comment',
      rrule: 'FREQ=DAILY;BYHOUR=0;BYMINUTE=0',
      dtstart: Date.UTC(9999, 0, 1)
    })
  }),
  makeAutomationListRow({
    catalogRef: { authority: { kind: 'desktop' }, selector: { kind: 'orphan' } },
    hostLabel: '',
    automation: makeAutomation({ id: 'orphan', name: 'Leftover host rule' })
  })
]

function renderPanel(width: number) {
  return (
    <div className="bg-background p-4 text-foreground" style={{ width }}>
      <AutomationUpcomingSchedulePanel rows={rows} now={NOW} />
    </div>
  )
}

export const wide = defineFixture({
  width: 720,
  render: () => renderPanel(688)
})

export const narrow = defineFixture({
  width: 360,
  render: () => renderPanel(328)
})
