import { mkdir, mkdtemp, realpath, rm, symlink, writeFile } from 'node:fs/promises'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { expect, it } from 'vitest'
import { readWorkspaceDebugPresets } from './openidea-debug-presets'

it('keeps the debug entry point, nested adapter paths and argv on the workspace host', async () => {
  const root = await realpath(await mkdtemp(join(tmpdir(), 'orca-launch-')))
  try {
    await mkdir(join(root, '.vscode'))
    const file = join(root, 'two words.py')
    await writeFile(file, '')
    await writeFile(
      join(root, '.vscode', 'launch.json'),
      `{
      // Placeholders inside adapter options refer to the active file on the host.
      "configurations": [{
        "type": "python", "request": "attach", "name": "Attach current file",
        "args": ["--name", "\${fileBasenameNoExtension}", ""],
        "pathMappings": [{"localRoot": "\${workspaceFolder}", "remoteRoot": "/app"}],
      }, { "type": "node", "request": "attach", "processId": "\${command:PickProcess}" }]
    }`
    )
    const presets = await readWorkspaceDebugPresets(root, file)
    expect(presets).toEqual([
      {
        id: 'launch-json:0:Attach current file',
        name: 'Attach current file',
        source: 'launch.json',
        adapter: 'debugpy',
        request: 'attach',
        program: undefined,
        args: ['--name', 'two words', ''],
        cwd: root,
        env: {},
        extraJson: JSON.stringify({ pathMappings: [{ localRoot: root, remoteRoot: '/app' }] })
      }
    ])
  } finally {
    await rm(root, { recursive: true, force: true })
  }
})

it('refuses a launch configuration redirected outside the workspace', async () => {
  const dir = await realpath(await mkdtemp(join(tmpdir(), 'orca-launch-boundary-')))
  try {
    const root = join(dir, 'project')
    await mkdir(root)
    await writeFile(join(root, 'main.py'), '')
    const outside = join(dir, 'outside')
    await mkdir(outside)
    await writeFile(join(outside, 'launch.json'), '{}')
    await symlink(outside, join(root, '.vscode'), 'junction')
    await expect(readWorkspaceDebugPresets(root, join(root, 'main.py'))).rejects.toThrow(
      'outside the IDE project'
    )
  } finally {
    await rm(dir, { recursive: true, force: true })
  }
})
