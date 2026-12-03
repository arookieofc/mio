import { mkdir, mkdtemp, realpath, rm, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, it } from 'vitest'
import { executeTaskPlan, readWorkspaceTasks } from './openidea-task-plan'

it('executes a shared build prerequisite once and blocks its dependants on failure', async () => {
  const root = await realpath(await mkdtemp(join(tmpdir(), 'orca-build-')))
  try {
    await mkdir(join(root, '.vscode'))
    const tasks = [
      { label: 'generate', type: 'process', command: 'generate', args: ['${fileBasename}'] },
      ...['left', 'right'].map((label) => ({
        label,
        type: 'process',
        command: label,
        dependsOn: 'generate'
      })),
      { label: 'all', dependsOn: ['left', 'right'], group: { kind: 'build', isDefault: true } },
      { label: 'cycle', dependsOn: ['generate', 'cycle'] }
    ]
    await writeFile(join(root, '.vscode', 'tasks.json'), JSON.stringify({ tasks }))
    const catalog = await readWorkspaceTasks(root)
    const file = join(root, 'example with spaces.go')
    const plan = await catalog.plan('${defaultBuildTask}', file)
    const calls: string[] = []
    await executeTaskPlan(
      plan,
      async (step, config) => {
        calls.push(step.name)
        if (step.name === 'generate') {
          expect(config.args).toEqual(['example with spaces.go'])
        }
      },
      () => {}
    )
    expect(calls).toEqual(['generate', 'left', 'right'])
    calls.length = 0
    await expect(
      executeTaskPlan(
        plan,
        async (step) => {
          calls.push(step.name)
          throw new Error('compiler failed')
        },
        () => {}
      )
    ).rejects.toThrow('compiler failed')
    expect(calls).toEqual(['generate'])
    await expect(catalog.plan('cycle', file)).rejects.toThrow('Circular task dependency')
  } finally {
    await rm(root, { recursive: true, force: true })
  }
})
