import { defineFixture } from '../../../component-fixtures/component-fixture'
import type {
  PipelineExecution,
  PipelineVisit
} from '../../../../../shared/automations/automation-pipeline'
import type { OrchestrationSessionWorker } from '../../../../../shared/orchestration-session-workers'
import type { RunTask } from './PipelineRunTrace'
import { PipelineFindingsPanel } from './PipelineFindingsPanel'
import { buildPipelineFindings } from './pipeline-findings-model'

const observedAt = Date.parse('2026-12-05T10:18:30Z')
const graph: PipelineExecution['graph'] = {
  entry: ['build'],
  maxSteps: 20,
  nodes: [
    { id: 'build', name: 'Build patch', prompt: 'Build' },
    { id: 'verify', name: 'Verify patch', prompt: 'Verify' },
    { id: 'review', name: 'Review checks', prompt: 'Review' }
  ],
  edges: []
}
const visits: PipelineVisit[] = [
  {
    taskId: 'verify-task',
    nodeId: 'verify',
    round: 1,
    parents: ['build-task'],
    test: {
      command: 'pnpm test src/access-rules.test.ts',
      exitCode: 1,
      timedOut: false,
      durationMs: 8_200,
      stdout: '',
      stderr: 'Expected read-only access to preserve the existing rules.',
      stdoutTruncated: false,
      stderrTruncated: false,
      error: null,
      startedAt: observedAt - 20_000,
      completedAt: observedAt - 11_800,
      headSha: '89a6b7c5e8fbc010'
    }
  },
  {
    taskId: 'review-task',
    nodeId: 'review',
    round: 1,
    parents: ['verify-task'],
    github: {
      kind: 'checks',
      state: 'failed',
      number: 184,
      base: 'main',
      headSha: '89a6b7c5e8fbc010',
      url: 'https://github.com/mio/fixture/pull/184',
      observedAt: observedAt - 4_000,
      checks: [
        {
          name: 'Integration / Linux',
          state: 'failed',
          url: 'https://github.com/mio/fixture/actions/runs/42'
        }
      ]
    }
  },
  {
    taskId: 'build-task',
    nodeId: 'build',
    round: 1,
    parents: [],
    hold: 'Approve the migration before continuing.'
  }
]
const tasks: RunTask[] = [
  {
    id: 'build-task',
    task_title: 'Build patch',
    status: 'completed',
    deps: '[]',
    created_at: '2026-12-05T10:17:00Z',
    completed_at: '2026-12-05T10:17:40Z'
  },
  {
    id: 'verify-task',
    task_title: 'Verify patch',
    status: 'failed',
    deps: '["build-task"]',
    created_at: '2026-12-05T10:17:40Z',
    completed_at: '2026-12-05T10:18:30Z',
    dispatch_id: 'dispatch-verify',
    result: 'src/auth/access-rules.ts:42 still allows writes in a read-only session.'
  },
  {
    id: 'review-task',
    task_title: 'Review checks',
    status: 'failed',
    deps: '["verify-task"]',
    created_at: '2026-12-05T10:18:30Z',
    completed_at: '2026-12-05T10:18:35Z'
  }
]
const workers: OrchestrationSessionWorker[] = [
  {
    dispatchId: 'dispatch-verify',
    taskId: 'verify-task',
    runId: 'run',
    title: 'Verify patch',
    agent: 'codex',
    state: 'completed',
    liveness: 'exited',
    host: 'local',
    worktreeId: null,
    paneKey: null,
    chatSessionId: null,
    startedAt: observedAt - 30_000,
    settledAt: observedAt - 5_000
  }
]

const findings = buildPipelineFindings({ graph, visits, tasks, workers })

export const mixed = defineFixture({
  width: 660,
  render: () => (
    <div className="bg-background p-4 text-foreground">
      <PipelineFindingsPanel findings={findings} />
    </div>
  ),
  interact: (frame) => {
    const trigger = frame.querySelector<HTMLButtonElement>('[data-slot="collapsible-trigger"]')
    trigger?.click()
  }
})

export const empty = defineFixture({
  width: 420,
  render: () => (
    <div className="bg-background p-4 text-foreground">
      <PipelineFindingsPanel findings={[]} />
    </div>
  )
})
