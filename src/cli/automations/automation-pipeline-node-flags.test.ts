import { describe, expect, it } from 'vitest'
import { REPEATED_FLAG_SEPARATOR } from '../arguments/args'
import { formatAutomationRun, formatAutomationShow } from './automation-format'
import {
  applyAutomationPipelineNodeConfigs,
  parseAutomationPipelineNodeConfigs,
  parseAutomationPipelineNodeOverrides
} from './automation-pipeline-node-flags'
import type { Automation } from '../../shared/automations/automation-definition'
import type { AutomationRun } from '../../shared/automations/history/automation-run'

const basePipeline = {
  entry: 'code',
  nodes: [
    { id: 'code', prompt: 'Implement' },
    { id: 'review', prompt: 'Review', agent: 'claude' as const, model: 'opus', effort: 'high' },
    {
      id: 'test',
      prompt: 'Run tests',
      testGate: { command: 'pnpm test', timeoutSeconds: 60, passed: 'review', failed: 'code' }
    }
  ],
  edges: [
    { from: 'code', to: 'test' },
    { from: 'test', to: 'review' },
    { from: 'test', to: 'code' }
  ]
}

describe('CLI pipeline node config & override flags', () => {
  it('parses repeated --node-config flags, applies updates and clears, and rejects invalid specs', () => {
    const flags = new Map<string, string | boolean>([
      [
        'node-config',
        ['code agent=codex model=gpt-5.6-sol effort=high', 'review effort=none'].join(
          REPEATED_FLAG_SEPARATOR
        )
      ]
    ])
    const configs = parseAutomationPipelineNodeConfigs(flags)!
    const updated = applyAutomationPipelineNodeConfigs(basePipeline, configs, { agent: 'claude' })

    expect(updated.nodes[0]).toMatchObject({
      id: 'code',
      agent: 'codex',
      model: 'gpt-5.6-sol',
      effort: 'high'
    })
    expect(updated.nodes[1]).toEqual({
      id: 'review',
      prompt: 'Review',
      agent: 'claude',
      model: 'opus'
    })

    const cleared = applyAutomationPipelineNodeConfigs(
      updated,
      parseAutomationPipelineNodeConfigs(new Map([['node-config', 'review clear']]))!,
      { agent: 'claude' }
    )
    expect(cleared.nodes[1]).toEqual({ id: 'review', prompt: 'Review' })

    expect(() =>
      applyAutomationPipelineNodeConfigs(
        basePipeline,
        parseAutomationPipelineNodeConfigs(new Map([['node-config', 'test agent=claude']]))!
      )
    ).toThrow(/only to nodes that start a worker/)

    expect(() =>
      applyAutomationPipelineNodeConfigs(
        basePipeline,
        parseAutomationPipelineNodeConfigs(new Map([['node-config', 'missing agent=claude']]))!
      )
    ).toThrow(/Unknown pipeline node "missing"/)

    expect(() =>
      parseAutomationPipelineNodeConfigs(new Map([['node-config', 'code agent=not-real']]))
    ).toThrow(/Unknown agent/)

    expect(() =>
      parseAutomationPipelineNodeConfigs(
        new Map([
          ['node-config', ['code agent=claude', 'code agent=codex'].join(REPEATED_FLAG_SEPARATOR)]
        ])
      )
    ).toThrow(/Duplicate --node-config/)
  })

  it('parses repeated --node-override flags for automations run', () => {
    const flags = new Map<string, string | boolean>([
      [
        'node-override',
        ['code agent=claude model=sonnet effort=medium', 'review clear'].join(
          REPEATED_FLAG_SEPARATOR
        )
      ]
    ])
    expect(parseAutomationPipelineNodeOverrides(flags)).toEqual({
      code: { agent: 'claude', model: 'sonnet', effort: 'medium' },
      review: { agent: null, model: null, effort: null }
    })
  })

  it('shows per-node execution config in automations show and overrides in automations run', () => {
    const automation = {
      id: 'auto-1',
      name: 'Build and review',
      prompt: 'Coordinate',
      precheck: null,
      agentId: 'codex',
      bot: { botId: 'bot-1', runsIn: 'new', resultsTo: 'none' },
      pipeline: basePipeline,
      projectId: '',
      executionTargetType: 'local',
      executionTargetId: 'local',
      schedulerOwner: 'local_host_service',
      workspaceMode: 'existing',
      workspaceId: null,
      baseBranch: null,
      reuseSession: false,
      timezone: 'UTC',
      rrule: 'FREQ=DAILY;BYHOUR=0;BYMINUTE=0',
      dtstart: Date.UTC(9999, 0, 1),
      enabled: true,
      nextRunAt: Date.UTC(9999, 0, 1),
      missedRunPolicy: 'run_once_within_grace',
      missedRunGraceMinutes: 60,
      createdAt: 1,
      updatedAt: 1
    } satisfies Automation

    const shown = formatAutomationShow({ automation })
    expect(shown).toContain('Pipeline: code, review, test')
    expect(shown).toContain('  code: default')
    expect(shown).toContain('  review: claude · opus · effort high')
    expect(shown).toContain('  test: testGate')

    const run = {
      id: 'run-rec-1',
      automationId: 'auto-1',
      orchestrationRunId: 'run_abc',
      pipelineNodeOverrides: {
        review: { agent: 'codex', model: 'gpt-5.5', effort: 'medium' }
      },
      title: 'Build and review run 1',
      scheduledFor: 1_700_000_000_000,
      status: 'pending',
      trigger: 'manual',
      workspaceId: null,
      sessionKind: 'chat',
      chatSessionId: null,
      terminalSessionId: null,
      terminalPaneKey: null,
      terminalPtyId: null,
      outputSnapshot: null,
      precheckResult: null,
      usage: null,
      error: null,
      startedAt: null,
      dispatchedAt: null,
      createdAt: 1_700_000_000_000
    } satisfies AutomationRun

    expect(formatAutomationRun({ run })).toContain(
      'nodeOverrides: review(agent=codex, model=gpt-5.5, effort=medium)'
    )
  })
})
