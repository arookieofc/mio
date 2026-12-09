import { defineFixture } from '../../../component-fixtures/component-fixture'
import type {
  PipelineExecution,
  PipelineVisit
} from '../../../../../shared/automations/automation-pipeline'
import type { OrchestrationSessionWorker } from '../../../../../shared/orchestration-session-workers'
import type { RunTask } from './PipelineRunTrace'
import { PipelineTimingScrubView } from './PipelineTimingScrubView'

const start = Date.parse('2026-12-05T10:00:00Z')
const at = (seconds: number) => new Date(start + seconds * 1_000).toISOString()
const visits: PipelineVisit[] = [
  { taskId: 'plan', nodeId: 'plan', round: 1, parents: [] },
  { taskId: 'build', nodeId: 'build', round: 1, parents: ['plan'] },
  { taskId: 'docs', nodeId: 'docs', round: 1, parents: ['plan'] },
  {
    taskId: 'verify',
    nodeId: 'verify',
    round: 1,
    parents: ['build', 'docs'],
    test: {
      command: 'pnpm test',
      exitCode: 0,
      timedOut: false,
      durationMs: 5_000,
      stdout: '',
      stderr: '',
      stdoutTruncated: false,
      stderrTruncated: false,
      error: null,
      startedAt: start + 90_000,
      completedAt: start + 95_000
    }
  }
]
const pipeline: PipelineExecution = {
  graph: {
    entry: ['plan'],
    maxSteps: 16,
    nodes: [
      { id: 'plan', name: 'Plan', prompt: 'Plan' },
      { id: 'build', name: 'Build', prompt: 'Build' },
      { id: 'docs', name: 'Docs', prompt: 'Docs' },
      { id: 'verify', name: 'Verify', prompt: 'Verify' }
    ],
    edges: []
  },
  visits
}
const tasks: RunTask[] = [
  { id: 'plan', from: 0, to: 16 },
  { id: 'build', from: 16, to: 86 },
  { id: 'docs', from: 16, to: 44 },
  { id: 'verify', from: 86, to: 100 }
].map(({ id, from, to }) => ({
  id,
  task_title: id,
  status: 'completed',
  deps: '[]',
  created_at: at(from),
  completed_at: at(to)
}))
const workers: OrchestrationSessionWorker[] = [
  {
    dispatchId: 'build-worker',
    taskId: 'build',
    runId: 'run',
    title: 'Build',
    agent: 'codex',
    state: 'completed',
    liveness: 'exited',
    host: 'local',
    worktreeId: null,
    paneKey: null,
    chatSessionId: null,
    startedAt: start + 21_000,
    settledAt: start + 85_000
  },
  {
    dispatchId: 'docs-worker',
    taskId: 'docs',
    runId: 'run',
    title: 'Docs',
    agent: 'claude',
    state: 'completed',
    liveness: 'exited',
    host: 'local',
    worktreeId: null,
    paneKey: null,
    chatSessionId: null,
    startedAt: start + 18_000,
    settledAt: start + 44_000
  }
]

export const concurrent = defineFixture({
  width: 680,
  render: () => (
    <div className="bg-background p-4 text-foreground">
      <PipelineTimingScrubView pipeline={pipeline} tasks={tasks} workers={workers} />
    </div>
  ),
  interact: (frame) => {
    const input = frame.querySelector<HTMLInputElement>('input[type="range"]')
    if (!input) {
      return
    }
    const setValue = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set
    setValue?.call(input, '400')
    input.dispatchEvent(new Event('input', { bubbles: true }))
  }
})

export const narrow = defineFixture({
  width: 375,
  render: () => (
    <div className="bg-background p-3 text-foreground">
      <PipelineTimingScrubView pipeline={pipeline} tasks={tasks} workers={workers} />
    </div>
  ),
  interact: (frame) => {
    const input = frame.querySelector<HTMLInputElement>('input[type="range"]')
    if (!input) {
      return
    }
    const setValue = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value')?.set
    setValue?.call(input, '920')
    input.dispatchEvent(new Event('input', { bubbles: true }))
  }
})
