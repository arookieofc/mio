import assert from 'node:assert/strict'
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { OpenIdeaDocuments } from '../../../../src/main/editor/openidea/openidea-documents'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import {
  configuredOpenIdeaServer,
  startOpenIdeaServer
} from '../../../../src/main/editor/openidea/openidea-server'

async function verify(): Promise<void> {
  const binary = configuredOpenIdeaServer()
  const python = process.env.OPENIDEA_SMOKE_PYTHON
  if (!binary || !python) {
    throw new Error(
      'Set ORCA_OPENIDEA_SERVER and OPENIDEA_SMOKE_PYTHON to the server and a Python interpreter with debugpy.'
    )
  }
  const root = await mkdtemp(join(tmpdir(), 'orca-ide-smoke-'))
  const source = join(root, 'main.ts')
  const program = join(root, 'example.py')
  const original = 'export const example = 1\n'
  process.env.OPENIDEA_TRUSTED_ROOT = root
  process.env.ORCA_BACKGROUND_LAUNCH = '1'
  const server = startOpenIdeaServer(binary)
  try {
    await Promise.all([
      writeFile(join(root, 'tsconfig.json'), '{"include":["*.ts"]}'),
      writeFile(source, original),
      writeFile(program, 'value = 40\nvalue += 2\nprint(value)\n')
    ])
    await server.initialize()
    await server.invoke('open_project', { path: root })
    const documents = new OpenIdeaDocuments()
    const draft = 'const label = "🍀中文";\nconst probe = { oldMember: true };\nprobe.'
    const views = await Promise.all(
      [0, 1].map(() => documents.run(server, source, { kind: 'open', text: draft }))
    )
    const [first, second] = views
    assert.ok(first.kind === 'opened' && second.kind === 'opened')
    const start = draft.indexOf('oldMember')
    const changes = [{ from: start, to: start + 'oldMember'.length, insert: 'unsavedOnly' }]
    const updated = await documents.run(server, source, {
      kind: 'edit',
      handle: first.handle,
      version: first.version,
      changes
    })
    assert.equal(updated.kind, 'updated')
    const current = draft.replace('oldMember', 'unsavedOnly')
    const stale = await documents.run(server, source, {
      kind: 'edit',
      handle: second.handle,
      version: second.version,
      changes
    })
    assert.deepEqual(stale, { kind: 'conflict', version: updated.version, text: current })
    await documents.run(server, source, { kind: 'close', handle: first.handle })
    const pos = { line: 2, col: 6 }
    const list = await documents.run(server, source, {
      kind: 'complete',
      handle: second.handle,
      version: updated.version,
      pos,
      trigger: '.'
    })
    assert.ok(
      list.kind === 'completion' && list.items.some((item) => item.label === 'unsavedOnly'),
      'missing draft member after closing first view'
    )
    await documents.run(server, source, { kind: 'close', handle: second.handle })
    assert.deepEqual(
      await documents.run(server, source, { kind: 'renew', handle: second.handle }),
      { kind: 'expired' }
    )
    const items = await server.invoke<{ label: string }[]>('lsp_snapshot_completion', {
      path: source,
      pos,
      text: current,
      request: 2
    })
    assert.ok(
      items.some((item) => item.label === 'unsavedOnly'),
      'missing snapshot member'
    )
    assert.equal(await readFile(source, 'utf8'), original)

    type DebugEvent = { type: string; session: number; event?: { kind: string; threadId: number } }
    const stopped = Promise.withResolvers<DebugEvent>()
    const exited = Promise.withResolvers<void>()
    const subscription = server.onEvent<DebugEvent>(({ event }) => {
      if (event.type !== 'debug') {
        return
      }
      if (event.event?.kind === 'stopped') {
        stopped.resolve(event)
      }
      if (event.event?.kind === 'terminated') {
        exited.resolve()
      }
    })
    await server.invoke('debug_set_breakpoints', {
      path: program,
      breakpoints: [{ line: 2, enabled: true }]
    })
    const session = await server.invoke<number>('debug_start', {
      config: {
        name: 'Orca smoke',
        adapter: 'debugpy',
        request: 'launch',
        program,
        args: [],
        cwd: root,
        env: {},
        extraJson: JSON.stringify({ python, console: 'internalConsole' })
      }
    })
    const signal = AbortSignal.timeout(30_000)
    const deadline = new Promise<never>((_, reject) =>
      signal.addEventListener('abort', () => reject(new Error('Timed out waiting for debugpy')), {
        once: true
      })
    )
    const paused = await Promise.race([stopped.promise, deadline])
    assert.equal(paused.session, session)
    const threadId = paused.event?.threadId
    const frames = await server.invoke<{ id: number; line: number }[]>('debug_stack_trace', {
      session,
      threadId
    })
    assert.equal(frames[0].line, 2)
    const variable = await server.invoke<{ value: string }>('debug_evaluate_in', {
      session,
      frameId: frames[0].id,
      expression: 'value',
      context: 'watch'
    })
    assert.equal(variable.value, '42')
    await server.invoke('debug_resume', { session, threadId })
    await Promise.race([exited.promise, deadline])
    subscription.dispose()
    console.log(
      'OpenIDEA verified TypeScript draft completion and Python breakpoint, evaluation and resume.'
    )
  } finally {
    server.close()
    await rm(root, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 })
  }
}

void verify().catch((error) => {
  console.error(error)
  process.exitCode = 1
})
