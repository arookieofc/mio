import { defineFixture } from '../../../component-fixtures/component-fixture'
import { PipelineGraphEditor } from './PipelineGraphEditor'

export const issueTriage = defineFixture({
  width: 720,
  render: () => (
    <PipelineGraphEditor
      initial={{
        nodes: [
          {
            id: 'triage',
            name: 'Triage issue',
            prompt: 'Read the issue and identify its acceptance criteria.'
          },
          {
            id: 'source',
            name: 'Inspect source',
            prompt: 'Locate the affected source.',
            dependsOn: ['triage']
          },
          {
            id: 'history',
            name: 'Review history',
            prompt: 'Read prior decisions.',
            dependsOn: ['triage']
          },
          {
            id: 'report',
            name: 'Write report',
            prompt: 'Summarize the findings.',
            dependsOn: ['source', 'history']
          }
        ]
      }}
      onApply={() => {}}
    />
  )
})
