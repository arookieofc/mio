import { defineFixture } from '../../component-fixtures/component-fixture'
import { CrewHandoffSummary } from './CrewHandoffSummary'
import { crewHandoffSummary } from './crew-handoff-summary-model'

const handoff = crewHandoffSummary({
  prompt: 'Review the release checklist and confirm the staging migration has a rollback plan.',
  reply: 'The staging migration passed. The runbook now includes the verified rollback steps.',
  files: ['docs/releases/staging-migration.md', 'reports/staging-verification.json'],
  omitted: ['Production validation was outside the staging assignment.']
})!

export const reportedHandoff = defineFixture({
  width: 400,
  render: () => <CrewHandoffSummary handoff={handoff} defaultOpen />
})
