import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { describe, expect, it } from 'vitest'
import { formatMioSessionAddress } from '../../shared/agent-session/identity/mio-session-address'
import { testMioSessionId } from '../../shared/agent-session/identity/mio-session-address-test-fixture'
import { getDefaultPersistedState } from '../../shared/mio-profiles/constants'
import { OrchestrationDb } from '../runtime/orchestration/db/orchestration-db'
import {
  createPipelineTasks,
  overridePipelineNode,
  routePipelineVisit
} from '../runtime/orchestration/db/pipeline-writer/pipeline-mutations'
import { readPipelineExecution } from '../runtime/orchestration/db/tasks/pipeline-execution'
import { withPipelineVisitLaunchDefaults } from '../runtime/rpc/methods/orchestration/worker/start/pipeline-visit-launch-defaults'
import {
  closeTestStore,
  createStore,
  testState,
  writeDataFile
} from '../persistence/persistence-test-harness'
import { buildPipelineCoordinatorInstructions } from './automation-pipeline-run'
import { AutomationService } from './automation-service'

const coordinator = testMioSessionId('7b0c4c55-1f7e-4c55-9d43-1b1a8c3c0a01')
const runId = 'run_node_exec_001'

const loopPipeline = {
  entry: 'code',
  nodes: [
    {
      id: 'code',
      name: 'Implement',
      prompt: 'Implement the fix',
      agent: 'codex' as const,
      model: 'gpt-5.5',
      effort: 'medium',
      workerAttempts: 2
    },
    {
      id: 'review',
      name: 'Review',
      prompt: 'Review the fix',
      agent: 'claude' as const,
      model: 'opus',
      effort: 'high'
    },
    {
      id: 'test',
      name: 'Run tests',
      prompt: 'Mio runs tests',
      testGate: { command: 'pnpm test', timeoutSeconds: 60, passed: 'review', failed: 'code' }
    }
  ],
  edges: [
    { from: 'code', to: 'test' },
    { from: 'test', to: 'review' },
    { from: 'test', to: 'code' },
    { from: 'review', to: 'code', when: 'Changes requested' }
  ]
}

describe('pipeline per-node dynamic overrides, retries, loops, and dispatch', () => {
  it('propagates trigger-time and mid-run overrides to ready visits, loops, retries, and SQLite reload', () => {
    const dir = mkdtempSync(join(tmpdir(), 'mio-pipeline-exec-'))
    const dbPath = join(dir, 'orchestration.sqlite')
    let db = new OrchestrationDb(dbPath)
    try {
      createPipelineTasks(
        db,
        runId,
        coordinator,
        'Ship fix',
        loopPipeline,
        'Context',
        undefined,
        undefined,
        undefined,
        { agent: 'claude', model: 'sonnet', effort: 'low' },
        { review: { effort: 'max' } }
      )

      const state0 = readPipelineExecution(db, runId)!
      expect(state0.resolvedNodes).toEqual({
        code: { agent: 'codex', model: 'gpt-5.5', effort: 'medium' },
        review: { agent: 'claude', model: 'opus', effort: 'max' }
      })
      const codeVisit1 = state0.visits[0]!
      expect(codeVisit1.execution).toEqual({ agent: 'codex', model: 'gpt-5.5', effort: 'medium' })

      // Mid-run override on ready visit updates its execution immediately.
      const run = db.getRun(runId)!
      const override1 = overridePipelineNode(db, run, 'code', {
        agent: 'claude',
        model: 'opus',
        effort: 'high'
      })
      expect(override1).toEqual({
        nodeId: 'code',
        override: { agent: 'claude', model: 'opus', effort: 'high' },
        resolved: { agent: 'claude', model: 'opus', effort: 'high' },
        updatedVisitTaskIds: [codeVisit1.taskId]
      })

      // Server-side worker-start defaults resolve from the updated ready visit.
      expect(withPipelineVisitLaunchDefaults(db, db.getTask(codeVisit1.taskId), {})).toEqual({
        agent: 'claude',
        model: 'opus',
        effort: 'high'
      })

      // Explicit caller agent override on worker-start does not get clobbered with old model/effort.
      expect(
        withPipelineVisitLaunchDefaults(db, db.getTask(codeVisit1.taskId), { agent: 'aider' })
      ).toEqual({
        agent: 'aider'
      })

      // Invalid mid-run override fails cleanly and leaves saved state untouched.
      expect(() =>
        overridePipelineNode(db, run, 'code', { model: 'haiku', effort: 'high' })
      ).toThrow(/haiku does not support effort high/)
      expect(() => overridePipelineNode(db, run, 'test', { agent: 'claude' })).toThrow(
        /only to nodes that start a worker/
      )
      expect(readPipelineExecution(db, runId)!.visits[0]?.execution).toEqual({
        agent: 'claude',
        model: 'opus',
        effort: 'high'
      })

      // Dispatch and fail attempt 1, then override code before retry: retry picks up the new override
      // while dispatched/failed attempt 1 keeps its historical execution.
      db.createDispatchContext({
        taskId: codeVisit1.taskId,
        assigneeHandle: formatMioSessionAddress(
          testMioSessionId('85754906-fca3-41ba-aaba-8e9030081d2e')
        ),
        creator: { kind: 'session', mioSessionId: coordinator },
        maxDepth: 1
      })
      db.updateTaskStatus(codeVisit1.taskId, 'dispatched')
      db.updateTaskStatus(codeVisit1.taskId, 'failed', 'Worker crashed')

      const override2 = overridePipelineNode(db, run, 'code', {
        agent: 'codex',
        model: 'gpt-5.6-sol',
        effort: 'ultra'
      })
      expect(override2.updatedVisitTaskIds).toEqual([])
      expect(readPipelineExecution(db, runId)!.visits[0]?.execution).toEqual({
        agent: 'claude',
        model: 'opus',
        effort: 'high'
      })

      // Manual --retry-of on the failed visit also sees the latest dynamic override.
      expect(
        withPipelineVisitLaunchDefaults(db, db.getTask(codeVisit1.taskId), { retryOf: 'ctx_prev' })
      ).toEqual({
        retryOf: 'ctx_prev',
        agent: 'codex',
        model: 'gpt-5.6-sol',
        effort: 'ultra'
      })

      // Automatic worker retry creates attempt 2 with the latest override.
      routePipelineVisit(db, run, codeVisit1.taskId, { retryWorker: true })
      const codeVisit2 = readPipelineExecution(db, runId)!.visits[1]!
      expect(codeVisit2).toMatchObject({
        nodeId: 'code',
        round: 2,
        retryAttempt: 2,
        execution: { agent: 'codex', model: 'gpt-5.6-sol', effort: 'ultra' }
      })

      // Persist across SQLite restart, route through test -> review -> back-edge to code.
      db.close()
      db = new OrchestrationDb(dbPath)
      const reloadedRun = db.getRun(runId)!
      db.updateTaskStatus(codeVisit2.taskId, 'completed', 'Fixed')
      routePipelineVisit(db, reloadedRun, codeVisit2.taskId, { next: ['test'] })
      const testVisit = readPipelineExecution(db, runId)!.visits[2]!
      expect(testVisit.execution).toBeUndefined()
      routePipelineVisit(
        db,
        reloadedRun,
        testVisit.taskId,
        { next: ['review'] },
        undefined,
        undefined,
        {
          result: 'Tests passed'
        }
      )
      const reviewVisit = readPipelineExecution(db, runId)!.visits[3]!
      expect(reviewVisit.execution).toEqual({ agent: 'claude', model: 'opus', effort: 'max' })

      // Clear code's runtime override mid-run, then loop back from review -> code:
      // round 3 reverts to code's schema config (codex / gpt-5.5 / medium).
      const cleared = overridePipelineNode(db, reloadedRun, 'code', null)
      expect(cleared).toEqual({
        nodeId: 'code',
        override: null,
        resolved: { agent: 'codex', model: 'gpt-5.5', effort: 'medium' },
        updatedVisitTaskIds: []
      })
      db.updateTaskStatus(reviewVisit.taskId, 'completed', 'Needs tweaks')
      routePipelineVisit(db, reloadedRun, reviewVisit.taskId, { next: ['code'] })
      const codeVisit3 = readPipelineExecution(db, runId)!.visits[4]!
      expect(codeVisit3).toMatchObject({
        nodeId: 'code',
        round: 3,
        execution: { agent: 'codex', model: 'gpt-5.5', effort: 'medium' }
      })
    } finally {
      db.close()
      rmSync(dir, { recursive: true, force: true })
    }
  })

  it('persists trigger-time nodeOverrides on AutomationRun without mutating automation.pipeline and supports definition edits keeping run history', async () => {
    testState.dir = mkdtempSync(join(tmpdir(), 'mio-auto-node-override-'))
    const automationId = 'pipeline-auto-1'
    writeDataFile({
      ...getDefaultPersistedState(testState.dir),
      automations: [
        {
          id: automationId,
          name: 'Pipeline workflow',
          prompt: 'Coordinate workflow',
          timezone: 'UTC',
          rrule: 'FREQ=DAILY;BYHOUR=0;BYMINUTE=0',
          dtstart: Date.UTC(9999, 0, 1),
          agentId: 'codex',
          enabled: true,
          nextRunAt: null,
          createdAt: 1,
          updatedAt: 1,
          bot: { botId: 'unavailable-test-bot', runsIn: 'new', resultsTo: 'none' },
          pipeline: loopPipeline
        }
      ]
    })
    let store = createStore()
    const service = new AutomationService(store, {})
    try {
      // Invalid override fails without creating a run row.
      await expect(
        service.runNow(automationId, undefined, { test: { agent: 'claude' } })
      ).rejects.toThrow(/only to nodes that start a worker/)
      await expect(
        service.runNow(automationId, undefined, { unknown: { agent: 'claude' } })
      ).rejects.toThrow(/Unknown workflow node/)
      expect(store.listAutomationRuns(automationId)).toEqual([])

      // Valid trigger-time override persists on the run and leaves saved pipeline untouched.
      const run = await service.runNow(automationId, undefined, {
        code: { agent: 'claude', model: 'sonnet', effort: 'high' }
      })
      expect(run.pipelineNodeOverrides).toEqual({
        code: { agent: 'claude', model: 'sonnet', effort: 'high' }
      })
      expect(store.listAutomations()[0]?.pipeline?.nodes[0]).toMatchObject({
        id: 'code',
        agent: 'codex',
        model: 'gpt-5.5',
        effort: 'medium'
      })

      // Definition-level update keeps automation ID and run history intact.
      const editedPipeline = {
        ...loopPipeline,
        nodes: loopPipeline.nodes.map((node) =>
          node.id === 'code'
            ? {
                id: node.id,
                name: node.name,
                prompt: node.prompt,
                workerAttempts: node.workerAttempts
              }
            : node
        )
      }
      store.updateAutomation(automationId, { pipeline: editedPipeline })
      await store.flushPendingOrThrowAsync({ drainToStableGeneration: false })

      service.stop()
      await closeTestStore(store)
      store = createStore()
      expect(store.listAutomations()[0]?.pipeline?.nodes[0]?.agent).toBeUndefined()
      expect(store.listAutomationRuns(automationId)).toHaveLength(1)
      expect(store.listAutomationRuns(automationId)[0]?.pipelineNodeOverrides).toEqual({
        code: { agent: 'claude', model: 'sonnet', effort: 'high' }
      })
    } finally {
      service.stop()
      await closeTestStore(store)
      rmSync(testState.dir, { recursive: true, force: true })
    }
  })

  it('builds coordinator instructions with resolved node configs, pipeline-override guidance, and worktree/keep-open flags', () => {
    const instructions = buildPipelineCoordinatorInstructions({
      automationPrompt: 'Coordinate this workflow',
      runId: 'run_xyz',
      pipeline: loopPipeline,
      defaults: { agent: 'claude' },
      overrides: { review: { model: 'sonnet', effort: 'medium' } },
      githubIssue: false,
      eventContext: ''
    })
    expect(instructions).toContain(
      'mio orchestration task-list --run run_xyz --graph --brief --full --json'
    )
    expect(instructions).toContain('mio orchestration worker-start --run run_xyz --task <taskId>')
    expect(instructions).toContain('--worktree current --keep-open')
    expect(instructions).toContain('omit --effort whenever no model is set')
    expect(instructions).toContain(
      'mio orchestration pipeline-override --run run_xyz --node <nodeId>'
    )
    expect(instructions).toContain('code: codex · gpt-5.5 · effort medium')
    expect(instructions).toContain('review: claude · sonnet · effort medium')
  })

  it('keeps backward compatibility when decoding legacy SQLite pipeline rows without defaults/overrides/execution', () => {
    const db = new OrchestrationDb(':memory:')
    try {
      createPipelineTasks(
        db,
        'run_legacy',
        coordinator,
        'Legacy',
        { nodes: [{ id: 'step', prompt: 'Do step' }] },
        ''
      )
      const state = readPipelineExecution(db, 'run_legacy')!
      expect(state.graph.defaults).toBeUndefined()
      expect(state.graph.overrides).toBeUndefined()
      expect(state.visits[0]?.execution).toBeUndefined()
      expect(
        withPipelineVisitLaunchDefaults(db, db.getTask(state.visits[0]!.taskId), {
          agent: 'codex'
        })
      ).toEqual({
        agent: 'codex'
      })
    } finally {
      db.close()
    }
  })
})
