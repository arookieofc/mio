import assert from 'node:assert/strict'
import { setTimeout as delay } from 'node:timers/promises'
import { mkdtemp, readFile, rm, writeFile } from 'node:fs/promises'
import { OpenIdeaDebugChannel } from '../../../../src/main/editor/openidea/openidea-debug-channel'
import { acquireOpenIdeaProject } from '../../../../src/main/editor/openidea/openidea-project'
import type { OpenIdeaDebugFrame } from '../../../../src/shared/rpc-contract/editor/openidea-debug'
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
      writeFile(join(root, 'types.ts'), 'export interface Marker { value: number }\n'),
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
    const withImport = 'const marker: import("./types").Marker = { value: 2 }'
    const edited = await documents.run(server, source, {
      kind: 'edit',
      handle: second.handle,
      version: updated.version,
      changes: [{ from: 0, to: current.length, insert: withImport }]
    })
    assert.ok(edited.kind === 'updated')
    const ready = AbortSignal.timeout(20_000)
    while (true) {
      const hover = await documents.run(server, source, {
        kind: 'hover',
        handle: second.handle,
        version: edited.version,
        pos: { line: 0, col: withImport.indexOf('Marker') + 1 }
      })
      if (hover.kind === 'hover' && hover.hover?.contents.value.includes('Marker')) {
        break
      }
      await delay(150, undefined, { signal: ready })
    }
    for (const action of ['definition', 'references'] as const) {
      const found = await documents.run(server, source, {
        kind: 'navigate',
        action,
        handle: second.handle,
        version: edited.version,
        pos: { line: 0, col: withImport.indexOf('Marker') + 1 }
      })
      assert.ok(
        found.kind === 'locations' &&
          found.items.some((item) => item.path.endsWith('types.ts') && item.range.start.col === 17),
        action
      )
      if (action === 'references') {
        assert.ok(
          found.items.some(
            (item) =>
              item.path.endsWith('main.ts') && item.range.start.col === withImport.indexOf('Marker')
          )
        )
      }
    }
    const outline = await documents.run(server, source, {
      kind: 'outline',
      handle: second.handle,
      version: edited.version
    })
    assert.ok(
      outline.kind === 'outline' &&
        outline.items.some((item) => item.name === 'marker' && item.selection_range.start.col === 6)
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

    await verifyDebugChannel(binary, root, program, python)
    console.log(
      'Verified split-view draft completion, cross-file definition and references, debug ownership, event replay, stepping and evaluation.'
    )
  } finally {
    server.close()
    await rm(root, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 })
  }
}

async function verifyDebugChannel(binary: string, root: string, program: string, python: string) {
  const owner = { root, worktreeId: 'smoke-workspace', caller: 'smoke-device' }
  const held = await acquireOpenIdeaProject(binary, root, owner.caller)
  try {
    const channel = await OpenIdeaDebugChannel.open(binary, owner)
    try {
      const stopped = Promise.withResolvers<number>()
      const stepped = Promise.withResolvers<void>()
      const exited = Promise.withResolvers<void>()
      let stopSequence = 0
      const observe = (frame: OpenIdeaDebugFrame) => {
        if (frame.kind !== 'event') {
          return
        }
        const event = frame.payload.event
        if (event.kind === 'stopped') {
          if (stopSequence === 0) {
            stopSequence = frame.sequence
            stopped.resolve(event.threadId)
          } else if (frame.sequence > stopSequence) {
            stepped.resolve()
          }
        } else if (event.kind === 'terminated') {
          exited.resolve()
        }
      }
      const detach = channel.subscribe(observe, 0)
      await channel.run({
        command: 'set_breakpoints',
        path: program,
        breakpoints: [{ line: 2, enabled: true }]
      })
      const session = await channel.run({
        command: 'start',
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
      assert.ok(typeof session === 'number')
      const signal = AbortSignal.timeout(30_000)
      const deadline = new Promise<never>((_, reject) =>
        signal.addEventListener('abort', () => reject(new Error('Timed out waiting for debugpy')), {
          once: true
        })
      )
      const threadId = await Promise.race([stopped.promise, deadline])
      detach()
      assert.throws(() =>
        OpenIdeaDebugChannel.find(channel.handle, { ...owner, caller: 'another-device' })
      )
      assert.throws(() =>
        OpenIdeaDebugChannel.find(channel.handle, { ...owner, worktreeId: 'another-workspace' })
      )
      await assert.rejects(channel.run({ command: 'resume', session, threadId }), /disconnected/)
      const resumed = OpenIdeaDebugChannel.find(channel.handle, owner)
      const replay: number[] = []
      resumed.subscribe((frame) => {
        if (frame.kind === 'event') {
          replay.push(frame.sequence)
          observe(frame)
        }
      }, stopSequence - 1)
      assert.equal(replay[0], stopSequence)
      async function verifyStop(line: number, value: string) {
        const frames = await resumed.run({
          command: 'stack_trace',
          session: Number(session),
          threadId
        })
        assert.ok(Array.isArray(frames) && frames[0]?.line === line)
        const result = await resumed.run({
          command: 'evaluate_in',
          session: Number(session),
          frameId: frames[0].id,
          expression: 'value',
          context: 'watch'
        })
        assert.ok(
          result && typeof result === 'object' && 'value' in result && result.value === value
        )
      }
      await verifyStop(2, '40')
      await resumed.run({ command: 'step_over', session, threadId })
      await Promise.race([stepped.promise, deadline])
      await verifyStop(3, '42')
      await resumed.run({ command: 'resume', session, threadId })
      await Promise.race([exited.promise, deadline])
    } finally {
      await channel.close()
    }
  } finally {
    held.server.close()
    held.release()
  }
}

void verify().catch((error) => {
  console.error(error)
  process.exitCode = 1
})
