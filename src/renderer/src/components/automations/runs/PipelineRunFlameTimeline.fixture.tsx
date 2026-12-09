import { useState } from 'react'
import { defineFixture } from '../../../component-fixtures/component-fixture'
import type { PipelineExecution } from '../../../../../shared/automations/automation-pipeline'
import type { OrchestrationSessionWorker } from '../../../../../shared/orchestration-session-workers'
import { PipelineRunFlameTimeline } from './PipelineRunFlameTimeline'

const pipeline: PipelineExecution = {
  graph: {
    nodes: [
      { id: 'plan', name: 'Plan changes', prompt: 'Plan' },
      { id: 'build', name: 'Build patch', prompt: 'Build' },
      { id: 'docs', name: 'Update docs', prompt: 'Document' },
      { id: 'check', name: 'Verify patch', prompt: 'Verify' }
    ],
    edges: [
      { from: 'plan', to: 'build' },
      { from: 'plan', to: 'docs' },
      { from: 'build', to: 'check' },
      { from: 'docs', to: 'check' },
      { from: 'check', to: 'build' }
    ],
    entry: ['plan'],
    maxSteps: 24
  },
  visits: [
    { taskId: 'a', nodeId: 'plan', round: 1, parents: [] },
    { taskId: 'b', nodeId: 'build', round: 1, parents: ['a'] },
    { taskId: 'c', nodeId: 'docs', round: 1, parents: ['a'] },
    { taskId: 'd', nodeId: 'check', round: 1, parents: ['b', 'c'] },
    { taskId: 'e', nodeId: 'build', round: 2, parents: ['d'] }
  ]
}

const epoch = Date.parse('2026-12-05T10:00:00Z')
const date = (seconds: number) => new Date(epoch + seconds * 1000).toISOString()
const tasks = [
  [0, 16],
  [16, 86],
  [16, 44],
  [90, 120],
  [122, 141]
].map(([start, end], index) => ({
  id: pipeline.visits[index].taskId,
  task_title: null,
  status: 'completed',
  deps: '[]',
  created_at: date(start),
  completed_at: date(end)
}))
const local: OrchestrationSessionWorker = {
  dispatchId: 'dispatch-b',
  taskId: 'b',
  runId: 'run',
  title: 'Build patch',
  agent: 'codex',
  state: 'completed',
  liveness: 'exited',
  host: 'local',
  worktreeId: null,
  paneKey: null,
  chatSessionId: null,
  startedAt: epoch + 21000,
  settledAt: epoch + 85000
}
const workers: OrchestrationSessionWorker[] = [
  local,
  { ...local, taskId: 'c', dispatchId: 'dispatch-c', agent: 'claude', host: 'remote' }
]

function Fixture({ initialSelection }: { initialSelection?: string }) {
  const [selected, setSelected] = useState(initialSelection)
  return (
    <PipelineRunFlameTimeline
      pipeline={pipeline}
      tasks={tasks}
      workers={workers}
      selected={selected}
      onSelect={setSelected}
    />
  )
}

export const parallel = defineFixture({ width: 640, render: () => <Fixture /> })
export const zoomed = defineFixture({
  width: 375,
  render: () => <Fixture initialSelection="b" />,
  interact: (frame) => {
    frame.querySelector<HTMLButtonElement>('header button')?.click()
  }
})
