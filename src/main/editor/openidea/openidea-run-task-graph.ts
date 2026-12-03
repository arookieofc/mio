import type { TaskProblems } from './openidea-task-problems'
import { executeTaskPlan, type TaskPlan, type TaskStep } from './openidea-task-plan'
import type { RunOutput } from './openidea-run-process'
import type { RunConfig } from './openidea-run-configs'

export async function runTaskGraph(
  plan: TaskPlan,
  debug: boolean,
  problems: TaskProblems,
  actions: {
    execute: (config: RunConfig, output: RunOutput) => Promise<{ code: number | null }>
    append: (text: string) => void
    check: () => void
    stop: () => Promise<void>
    exit: (code: number | null) => void
    ready: () => void
  }
) {
  const children = new Set<Promise<void>>()
  const failure = Promise.withResolvers<never>()
  function launch(step: TaskStep, config: RunConfig) {
    actions.append(`[${step.name}]\n`)
    for (const warning of step.warnings ?? []) {
      actions.append(`Problem matcher: ${warning}\n`)
    }
    const ready = Promise.withResolvers<void>()
    let observedReady = false
    const lines = problems.listen(step.matchers ?? [], (errors) => {
      if (!step.background) {
        return
      }
      if (errors) {
        if (debug) {
          ready.reject(new Error(`Task "${step.name}" reported compilation errors`))
        }
      } else {
        observedReady = true
        ready.resolve()
      }
    })
    const child = actions
      .execute(config, (text, kind) => {
        actions.append(text)
        lines.write(text, kind)
      })
      .then(({ code }) => {
        lines.finish()
        actions.check()
        if (code !== 0) {
          actions.exit(code)
          throw new Error(`Task "${step.name}" exited with ${code ?? 'a signal'}`)
        }
        if (step.background && !observedReady) {
          throw new Error(`Task "${step.name}" exited before reporting readiness`)
        }
      })
    children.add(child)
    void child.catch(failure.reject)
    return step.background ? Promise.race([child, ready.promise]) : child
  }
  try {
    await Promise.race([executeTaskPlan(plan, launch, actions.check), failure.promise])
    actions.check()
    if ([...plan.steps.values()].some((s) => s.background)) {
      actions.ready()
    }
    await Promise.all(children)
    actions.exit(0)
  } catch (error) {
    await actions.stop()
    await Promise.allSettled(children)
    throw error
  }
}
