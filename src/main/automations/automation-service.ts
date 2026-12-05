import type { AutomationUsageClient } from '../../shared/backend/backend-service-contract'
import { runAutomationRequestPrecheck } from './dispatch/automation-dispatch-request'
import { createAutomationDispatchQueue } from './dispatch/automation-dispatch-queue'
import type { Store } from '../persistence/loading-store/store'
import {
  isFinalAutomationRunStatus,
  type AutomationDispatchResult,
  type AutomationPrecheckResult,
  type AutomationRun
} from '../../shared/automations/history/automation-run'
import type { Automation } from '../../shared/automations/automation-definition'
import {
  captureLegacyRunTarget,
  resolveAutomationRunTarget,
  type AutomationRunTargetResult
} from './ownership/run-target-resolution'
import { writeAutomationRunUsage } from './run-history/run-usage-collection'
import type * as Launch from './launch/automation-launch'
import type { GitHubWorkflowIssue } from '../../shared/automations/github-workflow-gate'
import { createManualAutomationRun } from './dispatch/automation-manual-run'
import { createCoalescingKeyedRunner } from '../../shared/concurrency/coalescing-keyed-runner'
import { clearAutomationDispatchTokens } from './ownership/dispatch-tokens'
import {
  AutomationRunCompletionWatcher,
  type AutomationRunTerminalObserver
} from './observation/run-completion-watcher'
import { createAutomationRunWriter, type AutomationRunWriter } from './run-history/run-writer'
import { reportAutomationScheduleDrift } from './dispatch/schedule-drift-report'
import {
  canDispatchTo,
  describeScheduledTickRefusal,
  recordRefusedAutomationRun
} from './dispatch/dispatch-refusal'
import type { RunTerminalRetention } from './terminal-retention/run-terminal-retention'
import { AutomationWakeGate } from './dispatch/automation-wake-settle'
import type {
  AutomationsChangedPayload,
  PublishAutomationsChanged
} from '../../shared/remote-runtime/session-graph/runtime-client-events'
import type { AutomationRunEvent } from '../../shared/automation-event-triggers'
import {
  runForEvent,
  type AutomationOnceEffects,
  type AutomationTriggerRunContext,
  type EventRunOptions
} from './automation-trigger-runs'
import { runDueAutomations } from './automation-due-runs'
import { createDispatchableAutomationRun } from './dispatch/workflow-checkout-reservation'

const DEFAULT_TICK_MS = 60 * 1000

export class AutomationService {
  private readonly store: Store
  private readonly tickMs: number
  private timer: ReturnType<typeof setInterval> | null = null
  private readonly duePasses = createCoalescingKeyedRunner<void>()
  private stopped = false
  private dispatchGeneration = 0
  private readonly claudeUsage: AutomationUsageClient | null
  private readonly codexUsage: AutomationUsageClient | null
  private readonly allowRemoteHostScheduling: boolean
  private readonly terminalLauncher: Launch.AutomationTerminalLauncher | null
  private readonly botDispatcher: Launch.AutomationBotLauncher | null
  private readonly chatDispatcher: Launch.AutomationChatLauncher | null
  /** Shares this service's lanes and tick; `drain` closes unused completed run terminals. */
  readonly runTerminalRetention: RunTerminalRetention | null
  /** A bot's waits: their cards in its Chat, their expiry and removal. */
  once: AutomationOnceEffects | null = null
  /** Other schedules on this tick, such as bots' Look around; called while the scheduler runs. */
  onTick: (() => void) | null = null
  private readonly publish: PublishAutomationsChanged | null
  private readonly runs: AutomationRunWriter
  private readonly completionWatcher: AutomationRunCompletionWatcher | null
  private readonly dispatchQueue: ReturnType<typeof createAutomationDispatchQueue>
  /** Desktop automation traffic holds this lease to defer queued external probes. */
  externalProbePriority: (<T>(run: () => T) => T) | null = null
  readonly wakeGate = new AutomationWakeGate()

  constructor(
    store: Store,
    opts: {
      tickMs?: number
      claudeUsage?: AutomationUsageClient
      codexUsage?: AutomationUsageClient
      allowRemoteHostScheduling?: boolean
      terminalLauncher?: Launch.AutomationTerminalLauncher
      botDispatcher?: Launch.AutomationBotLauncher
      onRunRefused?: (automation: Automation, error: string) => void
      chatDispatcher?: Launch.AutomationChatLauncher
      terminalObserver?: AutomationRunTerminalObserver
      isHostQuitting?: () => boolean
      onAutomationsChanged?: PublishAutomationsChanged
      runTerminalRetention?: (service: AutomationService) => RunTerminalRetention
    } = {}
  ) {
    this.store = store
    this.tickMs = opts.tickMs ?? DEFAULT_TICK_MS
    this.claudeUsage = opts.claudeUsage ?? null
    this.codexUsage = opts.codexUsage ?? null
    this.allowRemoteHostScheduling = opts.allowRemoteHostScheduling ?? false
    this.terminalLauncher = opts.terminalLauncher ?? null
    this.botDispatcher = opts.botDispatcher ?? null
    this.chatDispatcher = opts.chatDispatcher ?? null
    this.publish = opts.onAutomationsChanged ?? null
    this.runs = createAutomationRunWriter(store, this.publish)
    this.dispatchQueue = createAutomationDispatchQueue({
      store,
      runs: this.runs,
      generation: () => this.dispatchGeneration,
      isActive: (generation) => !this.stopped && generation === this.dispatchGeneration,
      launcher: () => this.availableLauncher(),
      botDispatcher: this.botDispatcher,
      chatDispatcher: () =>
        this.allowRemoteHostScheduling || this.availableLauncher() ? this.chatDispatcher : null,
      resolveTarget: (current) => this.resolveTarget(current),
      onRunRefused: opts.onRunRefused,
      runPrecheck: (automationId, runId) => this.runPrecheck(automationId, runId),
      markDispatchResult: (result) => this.markDispatchResult(result),
      watchRun: (run) => this.completionWatcher?.watch(run)
    })
    this.completionWatcher = opts.terminalObserver
      ? new AutomationRunCompletionWatcher({
          observer: opts.terminalObserver,
          readRun: (automationId, runId) =>
            this.store.listAutomationRuns(automationId).find((entry) => entry.id === runId) ?? null,
          markDispatchResult: (result) => this.markDispatchResult(result),
          isHostQuitting: opts.isHostQuitting
        })
      : null
    this.runTerminalRetention = opts.runTerminalRetention?.(this) ?? null
  }

  publishAutomationsChanged(payload: AutomationsChangedPayload = {}): void {
    this.publish?.(payload)
  }

  start(): void {
    if (this.timer) {
      return
    }
    this.stopped = false
    this.timer = setInterval(() => {
      this.onTick?.()
      void this.evaluateDueRuns()
      this.dispatchQueue.drain()
      void this.runTerminalRetention?.sweep()
    }, this.tickMs)
    // Settles unclaimed pending rows before catch-up could claim one again.
    this.completionWatcher?.reconcileRetainedRuns(this.store.listAutomationRuns())
    this.dispatchQueue.drain()
    reportAutomationScheduleDrift(this.store.listAutomations())
    if (this.availableLauncher()) {
      void this.evaluateDueRuns()
    }
  }

  stop(): void {
    this.stopped = true
    this.dispatchGeneration += 1
    this.completionWatcher?.dispose()
    clearInterval(this.timer ?? undefined)
    this.timer = null
  }

  async runNow(
    automationId: string,
    issue?: GitHubWorkflowIssue,
    initialOnly?: boolean
  ): Promise<AutomationRun> {
    const generation = this.dispatchGeneration
    const create = () =>
      createManualAutomationRun({
        store: this.store,
        runs: this.runs,
        automationId,
        issue,
        initialOnly,
        allowRemoteHostScheduling: this.allowRemoteHostScheduling,
        launch: (automation, run, target) =>
          this.dispatchQueue.launch(automation, run, target, generation)
      })
    return issue || initialOnly
      ? await this.runInAutomationLane(automationId, create)
      : await create()
  }

  /** One run per source event; null when the automation no longer takes it (removed, paused, trigger gone). */
  runForEvent(automationId: string, event: AutomationRunEvent, gate?: EventRunOptions) {
    return runForEvent(this.triggerRunContext(), automationId, event, gate)
  }

  async recordRefusedRun(automationId: string): Promise<void> {
    const automation = this.store.listAutomations().find((entry) => entry.id === automationId)
    if (automation) {
      await recordRefusedAutomationRun({
        store: this.store,
        runs: this.runs,
        automation,
        allowRemoteHostScheduling: this.allowRemoteHostScheduling
      })
    }
  }

  async runPrecheck(automationId: string, runId: string): Promise<AutomationPrecheckResult | null> {
    return runAutomationRequestPrecheck(this.store, automationId, runId, (automation) =>
      this.resolveTarget(automation)
    )
  }

  async markDispatchResult(result: AutomationDispatchResult): Promise<AutomationRun> {
    const run = await this.runs.updateRun(result)
    clearAutomationDispatchTokens(run.automationId, run.id)
    if (!isFinalAutomationRunStatus(run.status)) {
      if (run.status === 'dispatched') {
        this.completionWatcher?.watch(run)
      }
      return run
    }
    this.completionWatcher?.forget(run.id)
    if (run.checkoutReservation) {
      this.dispatchQueue.drain()
    }
    // Duplicate completion effects must not recalculate usage with a later attribution window.
    if (run.usage) {
      return run
    }
    return await writeAutomationRunUsage({
      store: this.store,
      runs: this.runs,
      run,
      claudeUsage: this.claudeUsage,
      codexUsage: this.codexUsage
    })
  }

  /** A tick during a pass queues one more pass at that tick's time; later ticks replace it, so a pass spanning two or more ticks catches up only the newest one. */
  private evaluateDueRuns(): Promise<void> {
    const now = Date.now()
    return this.duePasses('due', 'due', async () => {
      // A run started in a dark wake is cut off by the next sleep.
      if (this.stopped || !this.wakeGate.admits(this.store)) {
        return
      }
      const generation = this.dispatchGeneration
      if (this.availableLauncher()) {
        this.completionWatcher?.markTerminalSurfaceReady()
      }
      await runDueAutomations({
        ctx: this.triggerRunContext(this.wakeGate.takeDelayMs(now, this.tickMs)),
        now,
        isActive: () => !this.stopped && generation === this.dispatchGeneration,
        captureTarget: (listed) =>
          captureLegacyRunTarget(this.store, listed, this.allowRemoteHostScheduling)
      })
    }).catch((error: unknown) => console.error('[automations] scheduler pass failed', error))
  }

  /** Captures the dispatch generation, so a stop() while it waits cancels the launch. */
  private triggerRunContext(wakeGateDelayMs = 0): AutomationTriggerRunContext {
    const generation = this.dispatchGeneration
    return {
      store: this.store,
      runs: this.runs,
      wakeGateDelayMs,
      createDispatchableRun: (target, ...args) =>
        createDispatchableAutomationRun(this.store, this.runs, target, ...args),
      inLane: (automationId, operation) => this.runInAutomationLane(automationId, operation),
      describeRefusal: (target) => {
        const canDispatch = canDispatchTo(
          { repo: Boolean(this.availableLauncher()), bot: Boolean(this.botDispatcher) },
          target
        )
        return describeScheduledTickRefusal(this.store, { target, canDispatch })
      },
      resolveTarget: (automation) => this.resolveTarget(automation),
      dispatch: (automation, run, target) =>
        this.dispatchQueue.request(automation, run, target, generation),
      launch: (automation, run, target, afterCreate) =>
        this.dispatchQueue.launch(automation, run, target, generation, afterCreate),
      once: this.once
    }
  }

  private resolveTarget(automation: Automation): AutomationRunTargetResult {
    return resolveAutomationRunTarget(this.store, automation, {
      allowRemoteHostScheduling: this.allowRemoteHostScheduling
    })
  }

  /** The terminal launcher, while a window graph can hold run terminals. */
  private availableLauncher(): Launch.AutomationLauncher | null {
    return this.terminalLauncher?.available() ? this.terminalLauncher.launch : null
  }

  /** Serialize dispatch and retention per automation until launch, without holding the lane during agent work. */
  runInAutomationLane<T>(automationId: string, operation: () => Promise<T>): Promise<T> {
    return this.dispatchQueue.inLane(automationId, operation)
  }
}
