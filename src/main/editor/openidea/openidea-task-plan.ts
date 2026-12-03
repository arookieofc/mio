import { createHash } from 'node:crypto'
import type { ProjectRunConfig } from '../../../shared/rpc-contract/editor/openidea-run'
import { asRecord } from '../../../shared/workspace-setup/setup-script-import-parsers'
import { hostConfiguration, readWorkspaceConfiguration } from './openidea-workspace-configuration'
import { taskProcessConfig } from './openidea-task-command'
import type { RunConfig } from './openidea-run-configs'

export type TaskStep = {
  name: string
  dependencies: string[]
  sequence: boolean
  config?: RunConfig
}
export type TaskPlan = { root: string; steps: Map<string, TaskStep> }

export async function readWorkspaceTasks(root: string) {
  const document = await readWorkspaceConfiguration(root, 'tasks.json')
  const defaults = hostConfiguration(document ?? {})
  const entries = new Map<string, Record<string, unknown> | null>()
  const defaultBuilds: string[] = []
  for (const raw of Array.isArray(defaults.tasks) ? defaults.tasks : []) {
    const record = asRecord(raw)
    if (!record) {
      continue
    }
    const task = hostConfiguration(record)
    const label =
      task.label ??
      (task.type === 'npm' && typeof task.script === 'string' ? `npm: ${task.script}` : undefined)
    if (typeof label !== 'string' || !label.trim()) {
      continue
    }
    entries.set(label, entries.has(label) ? null : task)
    const group = asRecord(task.group)
    if (group?.kind === 'build' && group.isDefault === true) {
      defaultBuilds.push(label)
    }
  }
  const revision = createHash('sha256').update(JSON.stringify(defaults)).digest('hex')
  function summary(label: string): ProjectRunConfig {
    return { id: `vscode-task:${label}`, name: label, revision, isTest: false }
  }
  function resolveLabel(label: string) {
    if (label !== '${defaultBuildTask}') {
      return label
    }
    if (defaultBuilds.length !== 1) {
      throw new Error('Expected one default build task in tasks.json')
    }
    return defaultBuilds[0]
  }
  async function plan(label: string, file?: string): Promise<TaskPlan> {
    const selected = resolveLabel(label)
    const steps = new Map<string, TaskStep>()
    const visiting = new Set<string>()
    const configs: Promise<void>[] = []
    function visit(name: string) {
      if (visiting.has(name)) {
        throw new Error(`Circular task dependency: ${[...visiting, name].join(' → ')}`)
      }
      if (steps.has(name)) {
        return
      }
      if (steps.size >= 128) {
        throw new Error('Task dependency graph exceeds 128 tasks')
      }
      const task = entries.get(name)
      if (!task) {
        throw new Error(
          `${task === null ? 'Duplicate task label' : 'Unknown workspace task'}: ${name}`
        )
      }
      if (task.isBackground ?? defaults.isBackground) {
        throw new Error(`Background task readiness is unsupported: ${name}`)
      }
      const depends = task.dependsOn
      const dependencies = typeof depends === 'string' ? [depends] : (depends ?? [])
      if (
        !Array.isArray(dependencies) ||
        !dependencies.every((v): v is string => typeof v === 'string')
      ) {
        throw new Error(`Expected task labels in dependsOn: ${name}`)
      }
      if (
        task.dependsOrder !== undefined &&
        task.dependsOrder !== 'sequence' &&
        task.dependsOrder !== 'parallel'
      ) {
        throw new Error(`Unknown task dependency order: ${name}`)
      }
      const step: TaskStep = { name, dependencies, sequence: task.dependsOrder === 'sequence' }
      steps.set(name, step)
      visiting.add(name)
      for (const dependency of dependencies) {
        visit(dependency)
      }
      visiting.delete(name)
    }
    visit(selected)
    for (const [name, step] of steps) {
      const task = entries.get(name)!
      if (step.dependencies.length && !task.command && !task.type && !defaults.command) {
        continue
      }
      configs.push(
        taskProcessConfig(root, file, name, defaults, task).then((config) => {
          step.config = config
        })
      )
    }
    await Promise.all(configs)
    return { root: selected, steps }
  }
  return { summaries: Array.from(entries.keys(), summary), plan, summary }
}

export async function executeTaskPlan(
  plan: TaskPlan,
  execute: (step: TaskStep, config: RunConfig) => Promise<void>,
  check: () => void
) {
  const pending = new Map<string, Promise<void>>()
  function run(name: string): Promise<void> {
    const existing = pending.get(name)
    if (existing) {
      return existing
    }
    const step = plan.steps.get(name)!
    const work = Promise.resolve().then(async () => {
      check()
      if (step.sequence) {
        for (const dependency of step.dependencies) {
          await run(dependency)
        }
      } else {
        await Promise.all(step.dependencies.map(run))
      }
      check()
      return step.config ? execute(step, step.config) : undefined
    })
    pending.set(name, work)
    return work
  }
  return run(plan.root)
}
