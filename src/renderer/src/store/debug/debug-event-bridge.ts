import { currentDebugConnection, invokeDebug } from './debug-runtime-connection'
import { listenNative } from '@/web/tauri-native-host'
import {
  createConsoleEntry,
  type DebugBreakpointState,
  type DebugCapabilities,
  type DebugConsoleEntry,
  type DebugEventPayload,
  type DebugSessionExceptionFilters,
  type DebugStackFrame,
  type DebugThreadInfo
} from './debug-session-types'

export type DebugEventBridgeHandlers = {
  getActiveSessionId: () => number | null
  hasSession: (sessionId: number) => boolean
  onStarted: (sessionId: number, name: string, adapter: string, parent?: number | null) => void
  appendConsole: (entry: DebugConsoleEntry) => void
  onProgramInput: (sessionId: number) => void
  onBreakpointsChanged: (path: string, states: DebugBreakpointState[]) => void
  onContinued: (sessionId: number) => void
  onThreadChanged: (sessionId: number, threads: DebugThreadInfo[]) => void
  onTerminated: (sessionId: number, exitCode?: number) => void
  onStopped: (params: {
    sessionId: number
    threadId: number
    threads: DebugThreadInfo[]
    frames: DebugStackFrame[]
    capabilities: DebugCapabilities | null
    exceptionFilters: DebugSessionExceptionFilters[]
  }) => Promise<void>
  onError: (msg: string) => void
}

let detachNative: (() => void) | undefined
export function installDebugEventListener(ops: DebugEventBridgeHandlers, isCurrent: () => boolean) {
  const revisions = new Map<number, number>()
  const receive = (payload: DebugEventPayload) => {
    if (!isCurrent()) {
      return
    }
    const sid = payload.session
    const ev = payload.event

    if (
      ev.kind === 'stopped' ||
      ev.kind === 'continued' ||
      ev.kind === 'terminated' ||
      ev.kind === 'exited'
    ) {
      revisions.set(sid, (revisions.get(sid) ?? 0) + 1)
    }
    const revision = revisions.get(sid)
    const stillCurrent = () => isCurrent() && revisions.get(sid) === revision
    if (ev.kind === 'started') {
      ops.onStarted(sid, ev.name, ev.adapter, ev.parent)
      return
    }

    const activeId = ops.getActiveSessionId()
    const knownSession = ops.hasSession(sid) || activeId === sid
    if (!knownSession && activeId !== null) {
      return
    }

    if (ev.kind === 'output') {
      ops.appendConsole(createConsoleEntry(ev.category, ev.output))
      return
    }
    if (ev.kind === 'programInput') {
      ops.onProgramInput(sid)
      return
    }
    if (ev.kind === 'breakpointsChanged') {
      void invokeDebug<DebugBreakpointState[]>('breakpoint_states', { path: ev.path })
        .then((states) => {
          if (stillCurrent()) {
            ops.onBreakpointsChanged(ev.path, states)
          }
        })
        .catch(() => {})
      return
    }
    if (ev.kind === 'continued') {
      ops.onContinued(sid)
      return
    }
    if (ev.kind === 'terminated' || ev.kind === 'exited') {
      ops.onTerminated(sid, ev.kind === 'exited' ? ev.code : undefined)
      return
    }
    if (ev.kind === 'thread') {
      if (sid === ops.getActiveSessionId()) {
        void invokeDebug<DebugThreadInfo[]>('threads', { session: sid })
          .then((threads) => {
            if (stillCurrent()) {
              ops.onThreadChanged(sid, threads)
            }
          })
          .catch(() => {})
      }
      return
    }
    if (ev.kind === 'stopped') {
      void (async () => {
        try {
          const [threads, frames, capabilities, exceptionFilters] = await Promise.all([
            invokeDebug<DebugThreadInfo[]>('threads', { session: sid }).catch(() => []),
            invokeDebug<DebugStackFrame[]>('stack_trace', {
              session: sid,
              threadId: ev.threadId
            }),
            invokeDebug<DebugCapabilities>('capabilities', { session: sid }).catch(() => null),
            invokeDebug<DebugSessionExceptionFilters[]>('exception_filters').catch(() => [])
          ])
          if (!stillCurrent()) {
            return
          }
          await ops.onStopped({
            sessionId: sid,
            threadId: ev.threadId,
            threads,
            frames,
            capabilities,
            exceptionFilters
          })
        } catch (err) {
          if (stillCurrent()) {
            ops.onError(err instanceof Error ? err.message : String(err))
          }
        }
      })()
    }
  }
  detachNative?.()
  detachNative = listenNative<DebugEventPayload>('debug:event', (payload) => {
    if (!currentDebugConnection()) {
      receive(payload)
    }
  })
  return receive
}
