import { defineFixture } from '../../../component-fixtures/component-fixture'
import type { AgentJournalRenderItem } from '../../../../../shared/agent-session/journal/agent-session-journal-types'
import { PipelineEvidenceFinder } from './PipelineEvidenceFinder'

const NOW = Date.parse('2026-12-05T10:15:00Z')

const items: AgentJournalRenderItem[] = [
  {
    itemId: 'read',
    revision: 1,
    sequence: 1,
    observedAt: NOW - 900_000,
    body: {
      kind: 'tool-call',
      name: 'Read',
      state: 'completed',
      input: { file_path: 'src/renderer/src/components/automations/runs/PipelineRunTrace.tsx' }
    }
  },
  {
    itemId: 'diff',
    revision: 1,
    sequence: 2,
    observedAt: NOW - 880_000,
    body: {
      kind: 'diff',
      path: 'src/renderer/src/components/automations/runs/pipeline-handoff-swimlanes-model.ts',
      paths: [
        'src/renderer/src/components/automations/runs/pipeline-handoff-swimlanes-model.ts',
        'src/renderer/src/components/automations/runs/PipelineHandoffSwimlanes.tsx'
      ],
      patch: {
        head: '+ export function buildPipelineHandoffSwimlanes(input) {\n+   // project real visits into lanes\n+ }',
        byteLength: 240,
        digest: 'sha256:fixture',
        truncated: false
      }
    }
  },
  {
    itemId: 'shell',
    revision: 1,
    sequence: 3,
    observedAt: NOW - 860_000,
    body: {
      kind: 'tool-call',
      name: 'Bash',
      state: 'failed',
      input: { command: 'pnpm test pipeline-handoff-swimlanes-model --maxWorkers=2' },
      output: {
        head: 'AssertionError: expected approved-waiting to be completed',
        byteLength: 120,
        digest: 'sha256:shell',
        truncated: true
      }
    }
  },
  {
    itemId: 'approval',
    revision: 1,
    sequence: 4,
    observedAt: NOW - 840_000,
    body: {
      kind: 'approval',
      title: 'Run the localization catalog check',
      description: 'The worker wants to verify the new zh.json entries.',
      toolName: 'Bash',
      detail: 'pnpm verify:localization-catalog',
      options: [],
      resolution: {
        state: 'resolved',
        selectedOptionId: 'allow',
        resolvedBy: 'desktop',
        resolvedAt: NOW - 830_000
      }
    }
  }
]

export const workerEvidence = defineFixture({
  width: 760,
  render: () => <PipelineEvidenceFinder items={items} startedAt={NOW - 950_000} />
})
