import {
  MIO_UNINSTALL_STEPS,
  type MioUninstallAgentEntry,
  type MioUninstallEntryState,
  type MioUninstallHostEntry,
  type MioUninstallPlan,
  type MioUninstallRunStepArgs,
  type MioUninstallStep
} from '../../../../../../shared/uninstall/mio-uninstall-types'

export function isMioUninstallProblem(state: MioUninstallEntryState): boolean {
  return state === 'error' || state === 'needs-user'
}

export function getMioUninstallStepStates(
  plan: MioUninstallPlan,
  step: MioUninstallStep
): MioUninstallEntryState[] {
  switch (step) {
    case 'agent-hooks':
      return plan.agents.map((entry) => entry.state)
    case 'cli-command':
      return plan.cliCommand ? [plan.cliCommand.state] : []
    case 'background-service':
      return plan.backgroundService ? [plan.backgroundService.state] : []
    case 'hook-scripts':
      return plan.hookScripts ? [plan.hookScripts.state] : []
    case 'ssh-hosts':
      return plan.hosts.map((entry) => entry.state)
    case 'terminal-daemon':
      return plan.terminalDaemon ? [plan.terminalDaemon.state] : []
  }
}

export function countMioUninstallProblems(plan: MioUninstallPlan): number {
  return MIO_UNINSTALL_STEPS.flatMap((step) => getMioUninstallStepStates(plan, step)).filter(
    isMioUninstallProblem
  ).length
}

/** Kept for a reason that can still clear (an agent that failed), not because another Mio build uses it. */
export function countMioUninstallPendingKept(plan: MioUninstallPlan): number {
  if (plan.otherMioBuildName) {
    return 0
  }
  return MIO_UNINSTALL_STEPS.flatMap((step) => getMioUninstallStepStates(plan, step)).filter(
    (state) => state === 'kept-shared'
  ).length
}

/** The scripts stay while any agent still runs them; once a retry clears the last agent they can go. */
export function shouldRemoveHookScriptsAfterAgentRetry(plan: MioUninstallPlan): boolean {
  return (
    plan.otherMioBuildName === null &&
    plan.hookScripts !== null &&
    plan.hookScripts.state !== 'removed' &&
    plan.agents.every((entry) => entry.state === 'removed' || entry.state === 'kept-shared')
  )
}

// An entry the step ran on but the returned plan no longer lists is gone from disk.
function mergeById<T extends { state: MioUninstallEntryState }>(
  previous: T[],
  next: T[],
  idOf: (entry: T) => string,
  only: readonly string[] | undefined
): T[] {
  const nextById = new Map(next.map((entry) => [idOf(entry), entry]))
  return previous.map((entry) => {
    const id = idOf(entry)
    if (only && !only.includes(id)) {
      return entry
    }
    return nextById.get(id) ?? { ...entry, state: 'removed' }
  })
}

function mergeSimple<T extends { state: MioUninstallEntryState }>(
  previous: T | null,
  next: T | null
): T | null {
  if (!previous) {
    return null
  }
  return next ?? { ...previous, state: 'removed' }
}

const agentId = (entry: MioUninstallAgentEntry): string => entry.agent
const hostId = (entry: MioUninstallHostEntry): string => entry.hostId

/** Takes only the entries the step ran on, so a backend rescan can't drop rows the user is reading. */
export function mergeMioUninstallStepResult(
  previous: MioUninstallPlan,
  next: MioUninstallPlan,
  { step, only }: MioUninstallRunStepArgs
): MioUninstallPlan {
  switch (step) {
    case 'agent-hooks':
      return { ...previous, agents: mergeById(previous.agents, next.agents, agentId, only) }
    case 'cli-command':
      return { ...previous, cliCommand: mergeSimple(previous.cliCommand, next.cliCommand) }
    case 'background-service':
      return {
        ...previous,
        backgroundService: mergeSimple(previous.backgroundService, next.backgroundService)
      }
    case 'hook-scripts':
      return { ...previous, hookScripts: mergeSimple(previous.hookScripts, next.hookScripts) }
    case 'ssh-hosts':
      return { ...previous, hosts: mergeById(previous.hosts, next.hosts, hostId, only) }
    case 'terminal-daemon':
      return {
        ...previous,
        terminalDaemon: mergeSimple(previous.terminalDaemon, next.terminalDaemon)
      }
  }
}

export function markMioUninstallStepFailed(
  plan: MioUninstallPlan,
  { step, only }: MioUninstallRunStepArgs,
  detail: string
): MioUninstallPlan {
  const fail = <T extends { state: MioUninstallEntryState; detail: string | null }>(
    entry: T
  ): T => ({ ...entry, state: 'error', detail })
  const failListed = <T extends { state: MioUninstallEntryState; detail: string | null }>(
    entries: T[],
    idOf: (entry: T) => string
  ): T[] => entries.map((entry) => (only && !only.includes(idOf(entry)) ? entry : fail(entry)))
  switch (step) {
    case 'agent-hooks':
      return { ...plan, agents: failListed(plan.agents, agentId) }
    case 'cli-command':
      return { ...plan, cliCommand: plan.cliCommand && fail(plan.cliCommand) }
    case 'background-service':
      return { ...plan, backgroundService: plan.backgroundService && fail(plan.backgroundService) }
    case 'hook-scripts':
      return { ...plan, hookScripts: plan.hookScripts && fail(plan.hookScripts) }
    case 'ssh-hosts':
      return { ...plan, hosts: failListed(plan.hosts, hostId) }
    case 'terminal-daemon':
      return { ...plan, terminalDaemon: plan.terminalDaemon && fail(plan.terminalDaemon) }
  }
}

/** Runs one step and folds its result into the plan; a thrown step marks its own rows as errors. */
async function runMioUninstallStep(
  plan: MioUninstallPlan,
  args: MioUninstallRunStepArgs,
  runStep: (args: MioUninstallRunStepArgs) => Promise<MioUninstallPlan>,
  failureDetail: string
): Promise<MioUninstallPlan> {
  try {
    return mergeMioUninstallStepResult(plan, await runStep(args), args)
  } catch (error) {
    console.error(`[uninstall] step ${args.step} failed:`, error)
    return markMioUninstallStepFailed(plan, args, failureDetail)
  }
}

/** Runs every step the plan has entries for, in order; one failed step doesn't stop the rest. */
export async function runMioUninstallSteps(
  initial: MioUninstallPlan,
  runStep: (args: MioUninstallRunStepArgs) => Promise<MioUninstallPlan>,
  failureDetail: string,
  onProgress: (plan: MioUninstallPlan, runningStep: MioUninstallStep | null) => void
): Promise<MioUninstallPlan> {
  let plan = initial
  for (const step of MIO_UNINSTALL_STEPS) {
    if (getMioUninstallStepStates(plan, step).length === 0) {
      continue
    }
    onProgress(plan, step)
    plan = await runMioUninstallStep(plan, { step }, runStep, failureDetail)
  }
  onProgress(plan, null)
  return plan
}
