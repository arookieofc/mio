import { randomUUID } from 'node:crypto'
import {
  OpenIdeaDebugEventSchema,
  type OpenIdeaDebugFrame,
  type OpenIdeaDebugOperation
} from '../../../shared/rpc-contract/editor/openidea-debug'
import { acquireOpenIdeaProject } from './openidea-project'
import { DebugWorkspaceTasks } from './openidea-debug-tasks'
import { runDebugCommand, startDebugAdapter } from './openidea-debug-command'

type Project = Awaited<ReturnType<typeof acquireOpenIdeaProject>>
type DebugOwner = { caller: string; worktreeId: string; root: string }
type Emit = (frame: OpenIdeaDebugFrame) => void
const channels = new Map<string, OpenIdeaDebugChannel>()
const projectChannels = new WeakMap<Project['server'], OpenIdeaDebugChannel>()

export class OpenIdeaDebugChannel {
  readonly handle = randomUUID()
  private readonly history: Extract<OpenIdeaDebugFrame, { kind: 'event' }>[] = []
  private readonly pending = new Set<Promise<unknown>>()
  private readonly events
  private readonly disconnect
  private listener?: Emit
  private expiry?: NodeJS.Timeout
  private closing?: Promise<void>
  private sequence = 0
  private launched = false
  private readonly tasks: DebugWorkspaceTasks

  private constructor(
    private readonly held: Project,
    private readonly owner: DebugOwner,
    binary: string
  ) {
    this.tasks = new DebugWorkspaceTasks(binary, owner)
    this.events = held.server.onEvent<{ type: string; session?: number; event?: unknown }>(
      ({ event }) => {
        if (event.type !== 'debug') {
          return
        }
        const data = OpenIdeaDebugEventSchema.safeParse(event)
        if (!data.success) {
          return
        }
        if (data.data.event.kind === 'terminated' || data.data.event.kind === 'exited') {
          this.tasks.exited(data.data.session)
        }
        const frame = { kind: 'event' as const, sequence: ++this.sequence, payload: data.data }
        if (frame.payload.event.kind === 'output' && frame.payload.event.output.length > 65536) {
          this.history.length = 0
        } else {
          this.history.push(frame)
          if (this.history.length > 256) {
            this.history.shift()
          }
        }
        if (this.listener) {
          try {
            this.listener(frame)
          } catch {
            this.detach(this.listener)
          }
        }
      }
    )
    this.disconnect = held.server.onClose(() => {
      void this.close('OpenIDEA debugger disconnected')
    })
  }

  static find(handle: string, owner: DebugOwner) {
    const channel = channels.get(handle)
    if (
      !channel ||
      channel.closing ||
      channel.owner.caller !== owner.caller ||
      channel.owner.worktreeId !== owner.worktreeId ||
      channel.owner.root !== owner.root
    ) {
      throw new Error('Debug session has expired')
    }
    return channel
  }

  static async open(binary: string, owner: DebugOwner) {
    const held = await acquireOpenIdeaProject(binary, owner.root, owner.caller)
    if (projectChannels.has(held.server)) {
      held.release()
      throw new Error('A debugger is already connected to this project')
    }
    const channel = new OpenIdeaDebugChannel(held, owner, binary)
    channels.set(channel.handle, channel)
    projectChannels.set(held.server, channel)
    try {
      await Promise.all([
        held.server.invoke('debug_replace_breakpoints', { files: {} }),
        held.server.invoke('debug_set_function_breakpoints', { breakpoints: [] }),
        held.server.invoke('debug_set_exception_breakpoints', { choices: {} })
      ])
      return channel
    } catch (error) {
      await channel.close()
      throw error
    }
  }

  subscribe(emit: Emit, after: number) {
    if (this.closing || this.listener) {
      throw new Error('Debug stream is unavailable')
    }
    if (after > this.sequence || after < (this.history[0]?.sequence ?? this.sequence + 1) - 1) {
      throw new Error('Debug stream history has expired')
    }
    clearTimeout(this.expiry)
    this.listener = emit
    try {
      emit({ kind: 'ready', handle: this.handle })
      for (const frame of this.history) {
        if (frame.sequence > after) {
          emit(frame)
        }
      }
    } catch (error) {
      this.detach(emit)
      throw error
    }
    return () => this.detach(emit)
  }

  private detach(emit: Emit): void {
    if (this.listener !== emit) {
      return
    }
    this.listener = undefined
    this.expiry = setTimeout(() => {
      void this.close()
    }, 60_000)
    this.expiry.unref()
  }

  async run(op: OpenIdeaDebugOperation): Promise<unknown> {
    if (op.command === 'release') {
      return this.close()
    }
    if (this.closing || !this.listener) {
      throw new Error('Debug stream is disconnected')
    }
    if (op.command === 'prepare_tasks' && this.launched) {
      throw new Error('Debug session already started')
    }
    if (op.command === 'start') {
      if (this.launched) {
        throw new Error('This debugger already launched a session')
      }
      this.launched = true
    }
    const request =
      op.command === 'prepare_tasks'
        ? this.tasks.prepare(this.held.server, op.tasks, op.watchReadiness === true)
        : op.command === 'start'
          ? this.start(op)
          : runDebugCommand(this.held.server, this.owner.root, op)
    this.pending.add(request)
    try {
      return await request
    } finally {
      this.pending.delete(request)
    }
  }

  private async start(op: Extract<OpenIdeaDebugOperation, { command: 'start' }>) {
    const { workspaceTasks, ...config } = op.config
    await this.tasks.check(workspaceTasks)
    const id = await startDebugAdapter(this.held.server, this.owner.root, config)
    this.tasks.started(id)
    return id
  }

  close(message = 'Debug session closed'): Promise<void> {
    this.closing ??= Promise.resolve().then(async () => {
      clearTimeout(this.expiry)
      this.events.dispose()
      this.disconnect.dispose()
      const emit = this.listener
      this.listener = undefined
      try {
        emit?.({ kind: 'closed', message })
      } catch {
        // The transport may have closed before its cleanup reached the channel.
      } finally {
        await this.tasks.stopPreparing()?.catch(() => {})
        await Promise.allSettled(this.pending)
        const server = this.held.server
        try {
          if (!server.closed && this.launched) {
            const sessions = await server.invoke<{ id: number }[]>('debug_sessions', {})
            await Promise.all(
              sessions.map(({ id }) => server.invoke('debug_stop', { session: id }))
            )
          }
        } catch {
          server.close()
        } finally {
          try {
            this.tasks.finish()
          } finally {
            channels.delete(this.handle)
            projectChannels.delete(server)
            this.held.release()
          }
        }
      }
    })
    return this.closing
  }
}
