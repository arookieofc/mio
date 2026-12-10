import { defineFixture } from '../../../component-fixtures/component-fixture'
import type { PipelineExecution } from '../../../../../shared/automations/automation-pipeline'
import type { RunTask } from './PipelineRunTrace'
import { PipelinePlanVsActualCard } from './PipelinePlanVsActualCard'

const start = Date.parse('2026-12-05T10:00:00Z')
const at = (seconds: number) => new Date(start + seconds * 1_000).toISOString()
const pipeline: PipelineExecution = {
  graph: {
    entry: ['plan'],
    maxSteps: 16,
    nodes: [
      { id: 'plan', name: 'Plan changes', prompt: 'Plan' },
      { id: 'build', name: 'Build patch', prompt: 'Build' },
      { id: 'verify', name: 'Verify patch', prompt: 'Verify' },
      { id: 'docs', name: 'Update docs', prompt: 'Docs' }
    ],
    edges: []
  },
  visits: [
    { taskId: 'plan-2', nodeId: 'plan', round: 1, parents: [] },
    { taskId: 'build-2', nodeId: 'build', round: 1, parents: ['plan-2'] },
    { taskId: 'verify-2', nodeId: 'verify', round: 1, parents: ['build-2'] },
    { taskId: 'docs-2', nodeId: 'docs', round: 1, parents: ['plan-2'] }
  ]
}
const currentStages: { id: string; from: number; to: number }[] = [
  { id: 'plan-2', from: 0, to: 14 },
  { id: 'build-2', from: 14, to: 70 },
  { id: 'verify-2', from: 70, to: 95 },
  { id: 'docs-2', from: 14, to: 32 }
]
const currentTasks: RunTask[] = currentStages.map(({ id, from, to }) => ({
  id,
  task_title: id,
  status: 'completed',
  deps: '[]',
  created_at: at(from),
  completed_at: at(to)
}))
const baseline: { pipeline: PipelineExecution; tasks: RunTask[] } = {
  pipeline: {
    ...pipeline,
    visits: [
      { taskId: 'plan-1', nodeId: 'plan', round: 1, parents: [] },
      { taskId: 'build-1', nodeId: 'build', round: 1, parents: ['plan-1'] },
      { taskId: 'verify-1', nodeId: 'verify', round: 1, parents: ['build-1'] }
    ]
  },
  tasks: [
    { id: 'plan-1', from: 0, to: 12 },
    { id: 'build-1', from: 12, to: 58 },
    { id: 'verify-1', from: 58, to: 92 }
  ].map(({ id, from, to }) => ({
    id,
    task_title: id,
    status: 'completed',
    deps: '[]',
    created_at: at(from),
    completed_at: at(to)
  }))
}

export const comparison = defineFixture({
  width: 620,
  render: () => (
    <div className="bg-background p-4 text-foreground">
      <PipelinePlanVsActualCard
        current={pipeline}
        currentTasks={currentTasks}
        baseline={baseline}
        baselineLabel="Run #23"
        state="ready"
      />
    </div>
  )
})

export const noEarlierRun = defineFixture({
  width: 420,
  render: () => (
    <div className="bg-background p-4 text-foreground">
      <PipelinePlanVsActualCard current={pipeline} currentTasks={currentTasks} state="none" />
    </div>
  )
})
