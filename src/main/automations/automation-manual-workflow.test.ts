import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, it } from 'vitest'
import { getDefaultPersistedState } from '../../shared/mio-profiles/constants'
import { AutomationPipelineSchema } from '../../shared/automations/automation-pipeline'
import {
  closeTestStore,
  createStore,
  testState,
  writeDataFile
} from '../persistence/persistence-test-harness'
import { AutomationService } from './automation-service'

it('records the chosen issue durably and returns the same run for concurrent starts', async () => {
  testState.dir = mkdtempSync(join(tmpdir(), 'mio-manual-issue-'))
  const pipeline = AutomationPipelineSchema.parse(
    JSON.parse(
      readFileSync(
        new URL('../../../examples/automations/github-bug.json', import.meta.url),
        'utf8'
      )
    )
  )
  const id = 'rubash-bug'
  writeDataFile({
    ...getDefaultPersistedState(testState.dir),
    automations: [
      {
        id,
        name: 'Rubash bugs',
        prompt: 'Investigate',
        timezone: 'UTC',
        rrule: 'FREQ=DAILY;BYHOUR=0;BYMINUTE=0',
        dtstart: Date.UTC(9999, 0, 1),
        agentId: 'codex',
        enabled: true,
        nextRunAt: null,
        createdAt: 1,
        updatedAt: 1,
        bot: { botId: 'unavailable-test-bot', runsIn: 'new', resultsTo: 'none' },
        pipeline,
        on: [
          { id: 'bugs', source: 'github', event: 'labeled', in: ['unixwin/rubash'], label: 'bug' }
        ]
      }
    ]
  })
  let store = createStore()
  const service = new AutomationService(store, {})
  try {
    const issue = { repository: 'unixwin/rubash', number: 2697 }
    const [first, second] = await Promise.all([
      service.runNow(id, issue),
      service.runNow(id, issue)
    ])
    expect(second.id).toBe(first.id)
    expect(first.orchestrationRunId).toBeTruthy()
    expect(first.manualGitHubIssue).toEqual(issue)
    expect(first.event).toBeUndefined()
    await expect(service.runNow(id, { repository: 'unixwin/other', number: 2697 })).rejects.toThrow(
      'not configured'
    )
    expect(store.listAutomationRuns(id).map((run) => run.id)).toEqual([first.id])
    service.stop()
    await closeTestStore(store)
    store = createStore()
    expect(store.listAutomationRuns(id)[0]?.manualGitHubIssue).toEqual(issue)
  } finally {
    service.stop()
    await closeTestStore(store)
    rmSync(testState.dir, { recursive: true, force: true })
  }
})
