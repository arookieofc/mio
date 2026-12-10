import { defineFixture } from '../../../component-fixtures/component-fixture'
import type { PipelineVisit } from '../../../../../shared/automations/automation-pipeline'
import { PipelineFailureEvidenceTree, PipelineTimeSplitBar } from './PipelineVisitDiagnostics'
import {
  pipelineVisitFailureEvidence,
  splitPipelineWallClock
} from './pipeline-visit-diagnostics-model'

const task = { id: 'verify', task_title: 'Verify patch', status: 'failed', deps: '[]' }
const visit: PipelineVisit = {
  taskId: task.id,
  nodeId: 'verify',
  round: 1,
  parents: [],
  test: {
    command: 'pnpm test access-rules.test.ts',
    exitCode: 1,
    timedOut: false,
    durationMs: 8200,
    stdout: '',
    stderr: 'Expected a read-only session to preserve the existing access rules.',
    stdoutTruncated: false,
    stderrTruncated: false,
    error: null,
    startedAt: 65000,
    completedAt: 73200,
    headSha: '89a6b7c5e8fbc010'
  },
  github: {
    kind: 'checks',
    state: 'failed',
    number: 184,
    base: 'main',
    headSha: '89a6b7c5e8fbc010',
    url: 'https://github.com/mio/fixture/pull/184',
    observedAt: 76000,
    checks: [{ name: 'Integration / Linux', state: 'failed' }]
  }
}

const split = splitPipelineWallClock({ start: 0, end: 80000 }, [
  { start: 8000, end: 65000, category: 'working' },
  { start: 48000, end: 65000, category: 'waiting' },
  { start: 65000, end: 73200, category: 'tool' }
])

export const failure = defineFixture({
  width: 460,
  render: () => (
    <div className="grid gap-3 rounded-lg border border-border/60 bg-card/30 p-3">
      <PipelineTimeSplitBar split={{ scope: 'visit', totalMs: 80000, totals: split }} />
      <PipelineFailureEvidenceTree evidence={pipelineVisitFailureEvidence(task, visit)!} />
    </div>
  ),
  interact: (frame) => {
    frame.querySelector<HTMLButtonElement>('[data-slot="collapsible-trigger"]')?.click()
    requestAnimationFrame(() => {
      frame.querySelectorAll<HTMLButtonElement>('[data-slot="collapsible-trigger"]')[1]?.click()
    })
  }
})

export const unknown = defineFixture({
  width: 375,
  render: () => (
    <div className="grid gap-3 rounded-lg border border-border/60 bg-card/30 p-3">
      <PipelineTimeSplitBar
        split={{
          scope: 'visit',
          totalMs: 32000,
          totals: { working: 0, tool: 0, waiting: 0, unattributed: 32000 }
        }}
      />
      <PipelineFailureEvidenceTree
        evidence={pipelineVisitFailureEvidence(task, {
          taskId: task.id,
          nodeId: 'verify',
          round: 2,
          parents: []
        })!}
      />
    </div>
  ),
  interact: (frame) =>
    frame.querySelector<HTMLButtonElement>('[data-slot="collapsible-trigger"]')?.click()
})
