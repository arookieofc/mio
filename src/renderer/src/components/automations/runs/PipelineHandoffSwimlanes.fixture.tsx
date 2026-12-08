import { defineFixture } from '../../../component-fixtures/component-fixture'
import type { PipelineGraph } from '../../../../../shared/automations/automation-pipeline'
import { PipelineHandoffSwimlanes } from './PipelineHandoffSwimlanes'

const NOW = Date.parse('2026-12-05T10:15:00Z')
const headSha = 'f63f8a610df0ec71b0cd7ad17f5b1f908393eeff'

const graph: PipelineGraph = {
  entry: ['plan'],
  maxSteps: 24,
  nodes: [
    { id: 'plan', name: 'Plan', prompt: 'Plan the change.' },
    {
      id: 'code',
      name: 'Implement',
      prompt: 'Implement it.',
      workerLaunch: { agent: 'codex' }
    },
    { id: 'test', name: 'Test', prompt: 'Run the tests.', agent: 'claude' },
    { id: 'review', name: 'Review', prompt: 'Review the diff.', workerLaunch: { agent: 'claude' } },
    {
      id: 'ci',
      name: 'CI',
      prompt: 'Verify CI.',
      githubGate: {
        kind: 'checks',
        base: 'main',
        required: ['build'],
        passed: 'ship',
        failed: 'code'
      }
    },
    { id: 'ship', name: 'Ship', prompt: 'Ship it.' }
  ],
  edges: [
    { from: 'plan', to: 'code' },
    { from: 'code', to: 'test' },
    { from: 'test', to: 'review' },
    { from: 'review', to: 'ci' },
    { from: 'ci', to: 'ship' },
    { from: 'ci', to: 'code', when: 'Checks fail' }
  ]
}

const visits = [
  { taskId: 't-plan', nodeId: 'plan', round: 1, parents: [], next: ['code'] },
  { taskId: 't-code', nodeId: 'code', round: 1, parents: ['t-plan'], next: ['test'] },
  {
    taskId: 't-test',
    nodeId: 'test',
    round: 1,
    parents: ['t-code'],
    next: ['review'],
    test: {
      command: 'pnpm test',
      exitCode: 0,
      timedOut: false,
      durationMs: 1500,
      stdout: 'passed',
      stderr: '',
      stdoutTruncated: false,
      stderrTruncated: false,
      error: null,
      startedAt: NOW - 900_000,
      completedAt: NOW - 800_000,
      headSha
    }
  },
  {
    taskId: 't-review',
    nodeId: 'review',
    round: 1,
    parents: ['t-test'],
    next: ['ci'],
    routeEvidence: { by: 'mio' as const, at: NOW - 700_000 }
  },
  {
    taskId: 't-ci',
    nodeId: 'ci',
    round: 1,
    parents: ['t-review'],
    hold: 'Required checks are still running.',
    github: {
      kind: 'checks' as const,
      state: 'pending' as const,
      number: 4364,
      base: 'main',
      headSha,
      url: 'https://github.com/o/r/pull/4364',
      observedAt: NOW - 600_000,
      checks: [{ name: 'build', state: 'pending' as const }]
    }
  }
]

const tasks = [
  {
    id: 't-plan',
    status: 'completed',
    deps: '[]',
    created_at: new Date(NOW - 1_000_000).toISOString(),
    completed_at: new Date(NOW - 980_000).toISOString()
  },
  {
    id: 't-code',
    status: 'completed',
    deps: '[]',
    dispatch_id: 'dispatch-code',
    created_at: new Date(NOW - 960_000).toISOString(),
    completed_at: new Date(NOW - 920_000).toISOString()
  },
  {
    id: 't-test',
    status: 'completed',
    deps: '[]',
    created_at: new Date(NOW - 910_000).toISOString(),
    completed_at: new Date(NOW - 800_000).toISOString()
  },
  {
    id: 't-review',
    status: 'completed',
    deps: '[]',
    dispatch_id: 'dispatch-review',
    created_at: new Date(NOW - 790_000).toISOString(),
    completed_at: new Date(NOW - 700_000).toISOString()
  },
  {
    id: 't-ci',
    status: 'ready',
    deps: '[]',
    created_at: new Date(NOW - 690_000).toISOString()
  }
]

const workers = [
  {
    dispatchId: 'dispatch-code',
    taskId: 't-code',
    runId: 'run-1',
    title: 'Implement',
    agent: 'codex',
    state: 'completed' as const,
    liveness: 'exited' as const,
    host: 'local' as const,
    chatSessionId: 'chat-code',
    worktreeId: 'folder:triage',
    paneKey: null,
    startedAt: NOW - 960_000,
    settledAt: NOW - 920_000
  },
  {
    dispatchId: 'dispatch-review',
    taskId: 't-review',
    runId: 'run-1',
    title: 'Review',
    agent: 'claude',
    state: 'completed' as const,
    liveness: 'exited' as const,
    host: 'local' as const,
    chatSessionId: 'chat-review',
    worktreeId: 'folder:triage',
    paneKey: null,
    startedAt: NOW - 790_000,
    settledAt: NOW - 700_000
  }
]

export const gatedSwimlanes = defineFixture({
  width: 760,
  render: () => (
    <PipelineHandoffSwimlanes
      graph={graph}
      visits={visits}
      tasks={tasks}
      workers={workers}
      selectedNodeId="ci"
      onSelectNode={() => {}}
      target={{ kind: 'local' }}
    />
  )
})
