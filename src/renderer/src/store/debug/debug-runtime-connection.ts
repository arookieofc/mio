import type { TaskDebugAction } from '../../../../shared/rpc-contract/editor/task-debug'
import type { RuntimeClientTarget } from '../../../../shared/remote-runtime/host-catalog/runtime-client-target'
import {
  OpenIdeaDebugFrame,
  type OpenIdeaDebugEvent,
  type OpenIdeaDebugOperation
} from '../../../../shared/rpc-contract/editor/openidea-debug'
import {
  resolveEditorHost,
  type OpenIdeaEditorContext
} from '@/lib/editor/file-operations/editor-language-host'
import { getRuntimeEnvironmentRevision } from '@/runtime/rpc/environment-revisions/runtime-environment-revision'
import { toRuntimeWorktreeSelector } from '@/runtime/rpc/targets/runtime-worktree-selector'
import { callRuntimeRpc } from '@/runtime/rpc/calls/runtime-rpc-call'
import { subscribeRuntimeRpc } from '@/runtime/rpc/subscriptions/runtime-rpc-subscribe'
import { invokeNative, isTauriNativeHost } from '@/web/tauri-native-host'
import type { DebugCapabilities } from './debug-session-types'

export type DebugCommand = OpenIdeaDebugOperation['command']
type EventListener = (payload: OpenIdeaDebugEvent, stopSequence?: number) => void
let active: RuntimeDebugConnection | undefined
let releasing: Promise<unknown> | undefined
export function currentDebugConnection() {
  return active
}
export function hasDebugTransport(): boolean {
  return Boolean(active) || isTauriNativeHost()
}

export function invokeDebug<T>(
  command: DebugCommand,
  args: Record<string, unknown> = {}
): Promise<T> {
  return active ? active.call(command, args) : invokeNative<T>(`mio_debug_${command}`, args)
}

export async function debugCapabilities(session: number): Promise<DebugCapabilities> {
  const connection = active
  const result = await invokeDebug<DebugCapabilities>('capabilities', { session })
  return {
    ...result,
    restartFrame: result.restartFrame && (connection?.supportsFrameRestart ?? isTauriNativeHost())
  }
}

class RuntimeDebugConnection {
  private handle?: string
  private sequence = 0
  private stream?: { unsubscribe: () => void }
  private closed = false
  private retry?: ReturnType<typeof setTimeout>
  private cancelOpening?: () => void
  private attemptId = 0
  private attempts = 0
  readonly revision
  private readonly worktree

  constructor(
    readonly context: OpenIdeaEditorContext,
    readonly target: RuntimeClientTarget,
    readonly supportsDataBreakpoints: boolean,
    readonly supportsFrameRestart: boolean,
    private readonly emit: EventListener,
    private readonly lost: (message: string) => void
  ) {
    this.worktree = toRuntimeWorktreeSelector(context.worktreeId ?? '')
    this.revision =
      target.kind === 'environment'
        ? getRuntimeEnvironmentRevision(target.environmentId)
        : undefined
  }

  async connect(): Promise<void> {
    if (
      this.target.kind === 'environment' &&
      this.revision !== getRuntimeEnvironmentRevision(this.target.environmentId)
    ) {
      throw new Error('The debug host pairing changed')
    }
    const id = ++this.attemptId
    const ready = Promise.withResolvers<void>()
    const cancel = () => ready.reject(new Error('Debug session has ended'))
    this.cancelOpening = cancel
    const current = () => !this.closed && id === this.attemptId
    const fail = (reason: unknown) => {
      if (!current()) {
        return
      }
      this.attemptId++
      ready.reject(reason)
      this.stream?.unsubscribe()
      this.stream = undefined
      if (this.handle) {
        this.reconnect()
      }
    }
    const timer = setTimeout(() => fail(new Error('Debug stream timed out')), 15_000)
    try {
      const opening = subscribeRuntimeRpc(
        this.target,
        'editor.debugConnect',
        {
          worktree: this.worktree,
          ...(this.handle ? { resume: { handle: this.handle, after: this.sequence } } : {})
        },
        {
          onEvent: (raw) => {
            if (!current()) {
              return
            }
            const parsed = OpenIdeaDebugFrame.safeParse(raw)
            if (!parsed.success) {
              fail(new Error('Invalid debug event'))
              return
            }
            const frame = parsed.data
            if (frame.kind === 'ready') {
              if (this.handle && this.handle !== frame.handle) {
                fail(new Error('Debug session changed during reconnect'))
                return
              }
              this.handle = frame.handle
              this.attempts = 0
              ready.resolve()
            } else if (frame.kind === 'closed') {
              ready.reject(new Error(frame.message))
              this.end(frame.message)
            } else if (frame.sequence === this.sequence + 1) {
              this.sequence = frame.sequence
              this.emit(frame.payload, frame.sequence)
            } else if (frame.sequence > this.sequence) {
              fail(new Error('Debug event stream interrupted'))
            }
          },
          onClose: () => fail(new Error('Debug stream disconnected')),
          onError: fail
        }
      ).then((subscription) => {
        if (current()) {
          this.stream = subscription
        } else {
          subscription.unsubscribe()
        }
      })
      await Promise.all([opening, ready.promise])
    } catch (error) {
      fail(error)
      throw error
    } finally {
      clearTimeout(timer)
      if (this.cancelOpening === cancel) {
        this.cancelOpening = undefined
      }
    }
  }

  private reconnect(): void {
    if (this.closed || this.retry) {
      return
    }
    if (this.attempts >= 5) {
      this.end('Lost connection to the debugger')
      return
    }
    this.retry = setTimeout(
      () => {
        if (this.closed) {
          return
        }
        this.retry = undefined
        void this.connect().catch(() => this.reconnect())
      },
      500 * 2 ** this.attempts++
    )
  }

  async taskControl(action: TaskDebugAction) {
    if (!this.handle || this.closed || active !== this) {
      throw new Error('Debug session has ended')
    }
    return callRuntimeRpc<{ dispatchId: string | null }>(
      this.target,
      'editor.taskDebugControl',
      { worktree: this.worktree, handle: this.handle, action },
      { expectedEnvironmentPairingRevision: this.revision, wake: false }
    )
  }

  async call<T>(command: DebugCommand, args: Record<string, unknown>): Promise<T> {
    if (!this.handle || this.closed || active !== this) {
      throw new Error('Debug session has ended')
    }
    const reply = await callRuntimeRpc<T>(
      this.target,
      'editor.debugCommand',
      { worktree: this.worktree, handle: this.handle, operation: { ...args, command } },
      {
        expectedEnvironmentPairingRevision: this.revision,
        wake: false
      }
    )
    if (command !== 'release' && (this.closed || active !== this)) {
      throw new Error('Debug session has ended')
    }
    return reply
  }

  private end(message?: string): void {
    if (this.closed) {
      return
    }
    this.closed = true
    this.cancelOpening?.()
    clearTimeout(this.retry)
    this.stream?.unsubscribe()
    if (active === this) {
      active = undefined
      if (message) {
        this.lost(message)
      }
    }
  }

  async release(): Promise<void> {
    if (this.closed) {
      return
    }
    const release = this.handle ? this.call('release', {}).catch(() => {}) : undefined
    releasing = release
    this.end()
    await release
  }
}

export async function connectDebugTransport(
  context: OpenIdeaEditorContext | undefined,
  onEvent: EventListener,
  onLost: (message: string) => void
) {
  await releasing
  const target = context ? resolveEditorHost(context) : { kind: 'local' as const }
  if (!target) {
    throw new Error('Cannot resolve the execution host for this debug session')
  }
  if (context?.worktreeId && context.workspaceRoot) {
    const status = await callRuntimeRpc<{
      configured: boolean
      debugProtocol?: number
      dataBreakpointsProtocol?: number
      restartFrameProtocol?: number
    }>(target, 'editor.openIdeaStatus', {}, { wake: true }).catch(() => null)
    if (status?.configured && status.debugProtocol === 1) {
      const next = new RuntimeDebugConnection(
        context,
        target,
        status.dataBreakpointsProtocol === 1,
        status.restartFrameProtocol === 1,
        onEvent,
        onLost
      )
      active = next
      try {
        await next.connect()
        return next
      } catch (error) {
        await next.release()
        throw error
      }
    }
  }
  if (target.kind !== 'local' || !isTauriNativeHost()) {
    throw new Error('The execution host needs an OpenIDEA debugger')
  }
  return undefined
}
