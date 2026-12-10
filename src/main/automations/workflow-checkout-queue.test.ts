import { mkdir, mkdtemp, rm, symlink } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, it } from 'vitest'
import { folderWorkspaceKey } from '../../shared/workspace/identity/workspace-scope'
import { getRepoMainWorktreeId } from '../../shared/worktree/id'
import { closeTestStore, createStore, testState } from '../persistence/persistence-test-harness'
import { AutomationService } from './automation-service'
import type { AutomationRun } from '../../shared/automations/history/automation-run'

it('retains a checkout across restart and admits its waiting folder alias only after completion', async () => {
  testState.dir = await mkdtemp(join(tmpdir(), 'mio-workflow-queue-'))
  const checkout = join(testState.dir, 'checkout')
  const alias = join(testState.dir, 'alias')
  const independent = join(testState.dir, 'independent')
  await mkdir(join(checkout, '.git'), { recursive: true })
  await mkdir(independent)
  await symlink(checkout, alias, 'junction')
  let store = createStore()
  const waiting = new Map<string, (run: AutomationRun) => void>()
  const openService = () =>
    new AutomationService(store, {
      allowRemoteHostScheduling: true,
      chatDispatcher: async ({ run, automation }) => ({
        workspaceId: automation.workspaceId!,
        sessionKind: 'chat',
        chatSessionId: run.id,
        terminalSessionId: null
      }),
      onAutomationsChanged: () => {
        for (const run of store.listAutomationRuns()) {
          if (run.status !== 'pending' && run.status !== 'dispatching') {
            waiting.get(run.automationId)?.(run)
            waiting.delete(run.automationId)
          }
        }
      }
    })
  function started(automationId: string) {
    const { promise, resolve } = Promise.withResolvers<AutomationRun>()
    waiting.set(automationId, resolve)
    return promise
  }
  let service = openService()
  try {
    const group = store.createProjectGroup({ name: 'Folder workflows', createdFrom: 'manual' })
    const automations = [checkout, alias, independent].map((path, index) => {
      const repo = {
        id: `workflow-${index}`,
        path,
        displayName: `Workflow ${index}`,
        badgeColor: '#fff',
        addedAt: 1
      }
      const folder =
        index > 0
          ? store.createFolderWorkspace({ projectGroupId: group.id, folderPath: path })
          : null
      if (!folder) {
        store.addRepo(repo)
      }
      return store.createAutomation({
        projectId: folder ? '' : repo.id,
        workspaceMode: 'existing',
        workspaceId: folder ? folderWorkspaceKey(folder.id) : getRepoMainWorktreeId(repo),
        name: repo.displayName,
        prompt: 'Check',
        pipeline: { nodes: [{ id: 'check', prompt: 'Check' }], edges: [] },
        agentId: 'codex',
        launchSetupPatch: { surface: 'chat' },
        timezone: 'UTC',
        rrule: 'FREQ=DAILY;BYHOUR=0;BYMINUTE=0',
        dtstart: Date.UTC(2100, 0, 1),
        enabled: false
      })
    })
    const [first, second, other] = automations
    const firstReady = started(first.id)
    const [initial, replay] = await Promise.all([
      service.runNow(first.id, undefined, undefined, true),
      service.runNow(first.id, undefined, undefined, true)
    ])
    expect(initial.id).toBe(replay.id)
    expect((await firstReady).status).toBe('dispatched')
    const queued = await service.runNow(second.id)
    const otherReady = started(other.id)
    await service.runNow(other.id)
    expect((await otherReady).status).toBe('dispatched')
    expect(queued.checkoutReservation?.key).toBe(initial.checkoutReservation?.key)
    expect(store.listAutomationRuns(second.id)[0]?.status).toBe('pending')

    service.stop()
    await closeTestStore(store)
    store = createStore()
    service = openService()
    const resumed = started(second.id)
    service.start()
    expect(store.listAutomationRuns(second.id)[0]?.status).toBe('pending')
    await service.markDispatchResult({ runId: initial.id, status: 'completed' })
    expect(await resumed).toMatchObject({
      id: queued.id,
      workspaceId: second.workspaceId,
      status: 'dispatched'
    })
  } finally {
    service.stop()
    await closeTestStore(store)
    await rm(testState.dir, { recursive: true, force: true })
  }
})
