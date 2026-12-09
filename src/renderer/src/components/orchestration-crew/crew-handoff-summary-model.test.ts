import { describe, expect, it } from 'vitest'
import { crewHandoffSummary } from './crew-handoff-summary-model'

describe('crewHandoffSummary', () => {
  it('keeps explicit references and omissions without treating prose as metadata', () => {
    const path = '/repo/agent-session-attachments/64f0bc7f-cd1b-4953-805d-5a28e88ea76d/report.pdf'
    expect(
      crewHandoffSummary({
        prompt: `Check @"${path}" and docs/plan.md.`,
        reply: 'Production logs were unavailable.',
        files: [path, ' reports/verification.json ', ''],
        omitted: ['Deployment record']
      })
    ).toEqual({
      brief: { kind: 'prompt', text: `Check @"${path}" and docs/plan.md.` },
      result: { kind: 'result', text: 'Production logs were unavailable.' },
      files: [path, 'reports/verification.json'],
      omitted: ['Deployment record']
    })
  })

  it('keeps crew previews distinguishable from results and reports no inferred omissions', () => {
    expect(crewHandoffSummary({ taskTitle: 'Review', replyPreview: 'Still checking…' })).toEqual({
      brief: { kind: 'task', text: 'Review' },
      result: { kind: 'preview', text: 'Still checking…' },
      files: [],
      omitted: []
    })
    expect(crewHandoffSummary({ prompt: ' ', reply: null, error: null })).toBeNull()
  })
})
