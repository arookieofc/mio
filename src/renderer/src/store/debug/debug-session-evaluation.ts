import { invokeDebug, hasDebugTransport } from './debug-runtime-connection'
import {
  captureDebugFrame,
  selectActiveDebugSession,
  type DebugGet,
  type DebugSessionState,
  type DebugSet
} from './debug-session-lifecycle'
import { savePersistedWatches } from './debug-session-paths'
import { createConsoleEntry, type DebugVariable, type DebugWatchEntry } from './debug-session-types'

export type DebugEvaluationActions = Pick<
  DebugSessionState,
  | 'evaluateIn'
  | 'evaluateExpression'
  | 'sendProgramInput'
  | 'setExceptionFilter'
  | 'addWatch'
  | 'removeWatch'
  | 'refreshWatches'
>

export function createDebugEvaluationActions(set: DebugSet, get: DebugGet): DebugEvaluationActions {
  return {
    evaluateIn: async (expression, context = 'repl') => {
      const { activeSessionId, activeFrameId } = get()
      if (activeSessionId === null) {
        throw new Error('No active debug session.')
      }
      return invokeDebug<DebugVariable>('evaluate_in', {
        session: activeSessionId,
        frameId: activeFrameId,
        expression,
        context
      })
    },

    evaluateExpression: async (expression) => {
      const trimmed = expression.trim()
      const { activeSessionId, supportsProgramInput } = get()
      if (!trimmed) {
        return
      }
      if (activeSessionId === null) {
        set((s) => ({
          consoleLines: [
            ...s.consoleLines,
            createConsoleEntry('stderr', 'No active debug session.\n')
          ]
        }))
        return
      }
      if (supportsProgramInput && get().status === 'running') {
        await get().sendProgramInput(`${expression}\n`)
        return
      }
      try {
        const result = await get().evaluateIn(trimmed, 'repl')
        set((s) => ({
          consoleLines: [
            ...s.consoleLines,
            createConsoleEntry('input', `> ${trimmed}\n`),
            createConsoleEntry(
              'result',
              `${result.value}${result.typeName ? ` (${result.typeName})` : ''}\n`
            )
          ]
        }))
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err)
        set((s) => ({
          consoleLines: [
            ...s.consoleLines,
            createConsoleEntry('input', `> ${trimmed}\n`),
            createConsoleEntry('stderr', `${msg}\n`)
          ]
        }))
      }
    },

    sendProgramInput: async (text) => {
      const sid = get().activeSessionId
      if (sid === null || !hasDebugTransport()) {
        return
      }
      set((s) => ({
        consoleLines: [...s.consoleLines, createConsoleEntry('input', text)]
      }))
      await invokeDebug('send_input', { session: sid, text }).catch((err) =>
        set({ lastError: err instanceof Error ? err.message : String(err) })
      )
    },

    setExceptionFilter: async (filterId, enabled) => {
      const state = get()
      const filters = selectActiveDebugSession(state)?.exceptionFilters
      if (state.pendingExceptionFilterChoices || !filters?.some((f) => f.filter === filterId)) {
        return
      }
      const choices = { ...state.exceptionFilterChoices, [filterId]: enabled }
      set({ pendingExceptionFilterChoices: choices })
      try {
        await invokeDebug('set_exception_breakpoints', { choices })
        if (get().pendingExceptionFilterChoices === choices) {
          set({ exceptionFilterChoices: choices, pendingExceptionFilterChoices: null })
        }
      } catch (err) {
        if (get().pendingExceptionFilterChoices === choices) {
          set({
            pendingExceptionFilterChoices: null,
            lastError: err instanceof Error ? err.message : String(err)
          })
        }
      }
    },

    addWatch: async (expression) => {
      const trimmed = expression.trim()
      if (!trimmed) {
        return
      }
      const entry: DebugWatchEntry = { id: `watch-${Date.now()}-${trimmed}`, expression: trimmed }
      const next = [...get().watches, entry]
      savePersistedWatches(next)
      set({ watches: next })
      await get().refreshWatches()
    },

    removeWatch: (id) => {
      const next = get().watches.filter((w) => w.id !== id)
      savePersistedWatches(next)
      set({ watches: next })
    },

    refreshWatches: async () => {
      const { activeSessionId, status, watches } = get()
      if (activeSessionId === null || status !== 'stopped' || watches.length === 0) {
        return
      }
      const current = captureDebugFrame(get)
      const updated = await Promise.all(
        watches.map(async (w) => {
          try {
            const res = await get().evaluateIn(w.expression, 'watch')
            return {
              ...w,
              value: res.value,
              typeName: res.typeName,
              variablesReference: res.variablesReference,
              error: undefined
            }
          } catch (err) {
            return {
              ...w,
              value: undefined,
              error: err instanceof Error ? err.message : String(err)
            }
          }
        })
      )
      if (current() && get().watches === watches) {
        set({ watches: updated })
      }
    }
  }
}
