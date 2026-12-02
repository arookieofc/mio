import { invokeDebug, hasDebugTransport, type DebugCommand } from './debug-runtime-connection'
import {
  captureDebugFrame,
  type DebugGet,
  type DebugSessionState,
  type DebugSet
} from './debug-session-lifecycle'
import { navigateToDebugSource, sessionFileKey, isSessionFile } from './debug-file-owner'
import { normalizeDebugPathKey } from './debug-session-paths'
import { createDebugSmartStepActions } from './debug-session-smart-step'
import type {
  DebugCapabilities,
  DebugScope,
  DebugStackFrame,
  DebugThreadInfo,
  DebugVariable
} from './debug-session-types'

async function runThreadStep(command: DebugCommand, get: DebugGet, set: DebugSet): Promise<void> {
  const { activeSessionId, activeThreadId } = get()
  if (activeSessionId === null) {
    return
  }
  await invokeDebug(command, {
    session: activeSessionId,
    threadId: activeThreadId ?? 1
  }).catch((err) => set({ lastError: err instanceof Error ? err.message : String(err) }))
}

export type DebugExecutionActions = Pick<
  DebugSessionState,
  | 'selectSession'
  | 'selectThread'
  | 'resume'
  | 'pause'
  | 'stepOver'
  | 'stepInto'
  | 'stepOut'
  | 'runToCursor'
  | 'startSmartStepInto'
  | 'selectSmartStepIndex'
  | 'chooseSmartStepTarget'
  | 'cancelSmartStep'
  | 'selectFrame'
  | 'expandVariables'
  | 'setVariable'
>

export function createDebugExecutionActions(set: DebugSet, get: DebugGet): DebugExecutionActions {
  return {
    selectSession: async (sessionId) => {
      const info = get().sessionsById[sessionId]
      if (!info) {
        return
      }
      set({
        activeSessionId: sessionId,
        sessionId,
        status: info.status,
        supportsProgramInput: Boolean(info.supportsProgramInput),
        frames: [],
        scopes: [],
        activeFrameId: null,
        stoppedLocation: null,
        smartStep: null
      })
      if (!hasDebugTransport()) {
        return
      }
      const current = captureDebugFrame(get)
      const [threads, capabilities] = await Promise.all([
        invokeDebug<DebugThreadInfo[]>('threads', { session: sessionId }).catch(() => []),
        invokeDebug<DebugCapabilities>('capabilities', { session: sessionId }).catch(() => null)
      ])
      if (!current()) {
        return
      }
      set({ threads, capabilities })
      const thread = threads.find((entry) => entry.id === info.stop?.threadId) ?? threads[0]
      if (info.status === 'stopped' && thread) {
        await get().selectThread(thread.id)
      }
    },

    selectThread: async (threadId) => {
      const sid = get().activeSessionId
      set({ activeThreadId: threadId, smartStep: null })
      if (sid === null || !hasDebugTransport()) {
        return
      }
      const current = captureDebugFrame(get)
      try {
        const frames = await invokeDebug<DebugStackFrame[]>('stack_trace', {
          session: sid,
          threadId
        })
        if (!current() || get().activeThreadId !== threadId) {
          return
        }
        const top = frames[0]
        set({
          frames,
          activeFrameId: top?.id ?? null,
          stoppedLocation: top?.path
            ? { fileKey: sessionFileKey(top.path), filePath: top.path, line: top.line }
            : null
        })
        if (top) {
          await get().selectFrame(top.id, true)
        }
      } catch (err) {
        set({ lastError: err instanceof Error ? err.message : String(err) })
      }
    },

    resume: async () => {
      set({ status: 'running', stoppedLocation: null, smartStep: null })
      await runThreadStep('resume', get, set)
    },
    pause: () => runThreadStep('pause', get, set),
    stepOver: () => {
      set({ smartStep: null })
      return runThreadStep('step_over', get, set)
    },
    stepInto: () => {
      set({ smartStep: null })
      return runThreadStep('step_into', get, set)
    },
    stepOut: () => {
      set({ smartStep: null })
      return runThreadStep('step_out', get, set)
    },

    runToCursor: async (
      filePath,
      line1Based,
      force = false,
      key = normalizeDebugPathKey(filePath)
    ) => {
      if (!isSessionFile(filePath, key)) {
        return
      }
      const { activeSessionId, activeThreadId } = get()
      if (activeSessionId === null || !hasDebugTransport()) {
        return
      }
      set({ status: 'running', stoppedLocation: null, smartStep: null })
      await invokeDebug('run_to', {
        session: activeSessionId,
        threadId: activeThreadId ?? 1,
        path: filePath,
        line: line1Based,
        force
      }).catch((err) => set({ lastError: err instanceof Error ? err.message : String(err) }))
    },

    ...createDebugSmartStepActions(set, get),

    selectFrame: async (frameId, navigate = true) => {
      const { activeSessionId, frames } = get()
      set({ activeFrameId: frameId })
      if (navigate) {
        const target = frames.find((f) => f.id === frameId)
        if (target?.path) {
          set({
            stoppedLocation: {
              fileKey: sessionFileKey(target.path),
              filePath: target.path,
              line: target.line
            }
          })
          navigateToDebugSource(target.path, target.line, target.column)
        }
      }
      if (activeSessionId === null) {
        return
      }
      const current = captureDebugFrame(get)
      try {
        const scopes = await invokeDebug<DebugScope[]>('scopes', {
          session: activeSessionId,
          frameId
        })
        if (!current()) {
          return
        }
        set({ scopes })
        const nonExpensive = scopes.filter((s) => !s.expensive).slice(0, 3)
        const expandList = nonExpensive.length > 0 ? nonExpensive : scopes.slice(0, 1)
        await Promise.all(
          expandList.map((scope) => get().expandVariables(scope.variablesReference))
        )
        if (current()) {
          void get().refreshWatches()
        }
      } catch (err) {
        set({ lastError: err instanceof Error ? err.message : String(err) })
      }
    },

    expandVariables: async (reference) => {
      const { activeSessionId } = get()
      if (activeSessionId === null || reference <= 0) {
        return
      }
      const current = captureDebugFrame(get)
      try {
        const vars = await invokeDebug<DebugVariable[]>('variables', {
          session: activeSessionId,
          reference
        })
        if (!current()) {
          return
        }
        set((s) => ({ variablesByRef: { ...s.variablesByRef, [reference]: vars } }))
      } catch (err) {
        set({ lastError: err instanceof Error ? err.message : String(err) })
      }
    },

    setVariable: async (container, name, value, evaluateName = null) => {
      const { activeSessionId, activeFrameId } = get()
      if (activeSessionId === null || !hasDebugTransport()) {
        return
      }
      const current = captureDebugFrame(get)
      try {
        const updated = await invokeDebug<DebugVariable>('set_variable', {
          session: activeSessionId,
          container,
          name,
          evaluateName,
          frameId: activeFrameId,
          value
        })
        if (!current()) {
          return
        }
        set((s) => {
          const list = s.variablesByRef[container]
          if (!list) {
            return {}
          }
          return {
            variablesByRef: {
              ...s.variablesByRef,
              [container]: list.map((v) => (v.name === name ? updated : v))
            }
          }
        })
        void get().refreshWatches()
      } catch (err) {
        set({ lastError: err instanceof Error ? err.message : String(err) })
      }
    }
  }
}
