import { defineFixture } from '../../../component-fixtures/component-fixture'
import { PipelineGraphEditor } from './PipelineGraphEditor'

export const issueTriage = defineFixture({
  width: 720,
  render: () => (
    <PipelineGraphEditor
      defaultAgent="claude"
      initial={{
        entry: 'code',
        maxSteps: 12,
        nodes: [
          {
            id: 'code',
            name: 'Implement',
            prompt: 'Implement the change and address review feedback.'
          },
          {
            id: 'review',
            name: 'Review',
            agent: 'codex',
            prompt: 'Review the change and report findings.'
          },
          { id: 'merge', name: 'Merge', prompt: 'Merge the approved change.' }
        ],
        edges: [
          { from: 'code', to: 'review' },
          { from: 'review', to: 'code', when: 'Changes requested' },
          { from: 'review', to: 'merge', when: 'Approved' }
        ]
      }}
      onApply={() => {}}
    />
  )
})
