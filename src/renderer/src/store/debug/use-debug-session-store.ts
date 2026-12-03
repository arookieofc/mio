import { debugLaunchSave, startConfiguredDebugger } from './debug-launch-tasks'
import { create } from 'zustand'
import { currentDebugConnection, connectDebugTransport } from './debug-runtime-connection'
import { isTauriNativeHost, invokeNative } from '@/web/tauri-native-host'
import { installDebugEventListener } from './debug-event-bridge'
import { createDebugDataBreakpointActions } from './debug-data-breakpoints'
import { createDebugEvaluationActions } from './debug-session-evaluation'
import { createDebugExecutionActions } from './debug-session-execution'
import {
  createDebugSessionEventHandlers,
  clearDebugFrameValues,
  pushFileBreakpoints,
  type DebugSessionState
} from './debug-session-lifecycle'
import {
  createDebugManagementActions,
  missingDebugAdapterOffer,
  loadPersistedFunctionBreakpoints,
  syncStoredBreakpointsAndFilters
} from './debug-session-management'
import {
  persistFileBreakpoints,
  loadPersistedBreakpoints,
  loadPersistedWatches,
  normalizeDebugPathKey
} from './debug-session-paths'
import { createConsoleEntry, type DebugSessionInfo } from './debug-session-types'

export {
  inferAdapterForFile,
  navigateToSourceLocation,
  normalizeDebugPathKey,
  resolveWorkspaceRoot,
  resolveWorkspaceRootForFile
} from './debug-session-paths'
export { selectActiveDebugSession } from './debug-session-lifecycle'
export type {
  DebugAdapterId,
  DebugAdapterStatus,
  DebugBreakpoint,
  DebugBreakpointState,
  DebugCapabilities,
  DebugDiscoveredLaunchConfig,
  DebugEvalContext,
  DebugFunctionBreakpoint,
  DebugInlineStepRange,
  DebugLaunchConfig,
  DebugMissingAdapterOffer,
  DebugScope,
  DebugSessionExceptionFilters,
  DebugSessionInfo,
  DebugSessionStatus,
  DebugSmartStepState,
  DebugStackFrame,
  DebugThreadInfo,
  DebugVariable,
  DebugWatchEntry
} from './debug-session-types'

const persistedBreakpoints = loadPersistedBreakpoints()

let launchGeneration = 0
let launchInFlight: Promise<void> | undefined

export const useDebugSessionStore = create<DebugSessionState>((set, get) => ({
  selectedLaunchPresets: {},
  selectLaunchPreset: (workspace, id) =>
    set((s) => ({ selectedLaunchPresets: { ...s.selectedLaunchPresets, [workspace]: id } })),
  breakpointsByFile: persistedBreakpoints.byKey,
  breakpointPathsByKey: persistedBreakpoints.pathsByKey,
  breakpointStatesByFile: {},
  breakpointsMuted: false,
  functionBreakpoints: loadPersistedFunctionBreakpoints(),
  adapterStatuses: [],
  installingAdapterId: null,
  missingAdapterOffer: null,
  sessionsById: {},
  activeSessionId: null,
  sessionId: null,
  status: 'idle',
  threads: [],
  activeThreadId: null,
  activeFrameId: null,
  frames: [],
  scopes: [],
  variablesByRef: {},
  capabilities: null,
  pendingExceptionFilterChoices: null,
  exceptionFilterChoices: {},
  watches: loadPersistedWatches(),
  supportsProgramInput: false,
  stoppedLocation: null,
  smartStep: null,
  consoleLines: [],
  lastError: null,
  panelOpen: false,

  setPanelOpen: (open) => set({ panelOpen: open }),
  clearConsole: () => set({ consoleLines: [], lastError: null }),

  setBreakpointsMuted: async (muted) => {
    set({ breakpointsMuted: muted })
    await Promise.all([
      syncStoredBreakpointsAndFilters(get, set, pushFileBreakpoints),
      get().syncDataBreakpoints()
    ])
  },

  toggleBreakpoint: async (filePath, line1Based, key = normalizeDebugPathKey(filePath)) => {
    const current = get().breakpointsByFile[key] ?? []
    const exists = current.some((b) => b.line === line1Based)
    const next = exists
      ? current.filter((b) => b.line !== line1Based)
      : [...current, { line: line1Based, enabled: true }].sort((a, b) => a.line - b.line)

    persistFileBreakpoints(filePath, next, get, set, key)
    await pushFileBreakpoints(filePath, next, set, get().breakpointsMuted, key)
  },

  updateBreakpoint: async (filePath, line1Based, patch, key = normalizeDebugPathKey(filePath)) => {
    const current = get().breakpointsByFile[key] ?? []
    const next = current.map((bp) => (bp.line === line1Based ? { ...bp, ...patch } : bp))
    persistFileBreakpoints(filePath, next, get, set, key)
    await pushFileBreakpoints(filePath, next, set, get().breakpointsMuted, key)
  },

  removeBreakpoint: async (filePath, line1Based, key = normalizeDebugPathKey(filePath)) => {
    const current = get().breakpointsByFile[key] ?? []
    const next = current.filter((bp) => bp.line !== line1Based)
    persistFileBreakpoints(filePath, next, get, set, key)
    await pushFileBreakpoints(filePath, next, set, get().breakpointsMuted, key)
  },

  remapFileBreakpoints: (filePath, next, key = normalizeDebugPathKey(filePath)) => {
    persistFileBreakpoints(filePath, next, get, set, key)
    void pushFileBreakpoints(filePath, next, set, get().breakpointsMuted, key)
  },

  startSession: async (config, context, reloadPreset) => {
    if (launchInFlight) {
      const previous = launchGeneration
      if (get().status !== 'idle') {
        return
      }
      await launchInFlight
      if (previous !== launchGeneration || get().status !== 'idle') {
        return
      }
      return get().startSession(config, context, reloadPreset)
    }
    const settled = Promise.withResolvers<void>()
    launchInFlight = settled.promise
    if (get().activeSessionId !== null || currentDebugConnection()) {
      await get().stopSession()
    }
    const generation = ++launchGeneration
    const isCurrent = () => generation === launchGeneration
    const receive = installDebugEventListener(createDebugSessionEventHandlers(get, set), isCurrent)
    set({
      status: 'starting',
      lastError: null,
      missingAdapterOffer: null,
      threads: [],
      frames: [],
      ...clearDebugFrameValues(get().watches),
      capabilities: null,
      pendingExceptionFilterChoices: null,
      supportsProgramInput: false,
      stoppedLocation: null,
      smartStep: null,
      panelOpen: true,
      consoleLines: [createConsoleEntry('system', `Starting ${config.adapter}: ${config.name}\n`)]
    })
    let launchConfig = config
    let connection: ReturnType<typeof currentDebugConnection>
    try {
      const save = debugLaunchSave(config, context, isCurrent)
      connection = await connectDebugTransport(
        context,
        (payload) => {
          receive(payload)
          if (
            (payload.event.kind === 'terminated' || payload.event.kind === 'exited') &&
            get().status === 'terminated'
          ) {
            void currentDebugConnection()?.release()
          }
        },
        (message) => {
          if (!isCurrent()) {
            return
          }
          launchGeneration++
          set({
            status: 'terminated',
            activeSessionId: null,
            sessionId: null,
            sessionsById: {},
            stoppedLocation: null,
            pendingExceptionFilterChoices: null,
            frames: [],
            activeFrameId: null,
            ...clearDebugFrameValues(get().watches),
            lastError: message
          })
        }
      )
      if (!isCurrent()) {
        await connection?.release()
        return
      }
      await syncStoredBreakpointsAndFilters(get, set, pushFileBreakpoints)
      if (!isCurrent()) {
        return
      }
      if (save) {
        const assertSaved = await save()
        if (isCurrent() && reloadPreset) {
          launchConfig = await reloadPreset()
          assertSaved?.()
        }
        if (!isCurrent()) {
          return
        }
      }
      const sid = await startConfiguredDebugger(launchConfig, connection, (output) =>
        receive({ session: 0, event: { kind: 'output', category: 'console', output } })
      )
      if (!isCurrent()) {
        if (!connection && isTauriNativeHost()) {
          await invokeNative('poc_debug_stop', { session: sid }).catch(() => {})
        }
        return
      }
      set((s) => {
        if (s.status === 'terminated') {
          return {}
        }
        const info: DebugSessionInfo = s.sessionsById[sid] ?? {
          id: sid,
          name: launchConfig.name,
          adapter: launchConfig.adapter,
          parent: null,
          status: s.status === 'stopped' ? 'stopped' : 'running'
        }
        const nextActive = s.activeSessionId ?? sid
        return {
          sessionsById: { ...s.sessionsById, [sid]: info },
          activeSessionId: nextActive,
          sessionId: nextActive,
          status: s.status === 'stopped' ? 'stopped' : 'running'
        }
      })
    } catch (err) {
      await connection?.release()
      if (!isCurrent() || get().status === 'terminated') {
        return
      }
      const msg = err instanceof Error ? err.message : String(err)
      set((s) => ({
        status: 'idle',
        sessionsById: {},
        pendingExceptionFilterChoices: null,
        activeSessionId: null,
        sessionId: null,
        lastError: msg,
        missingAdapterOffer: missingDebugAdapterOffer(launchConfig, msg, connection, context),
        consoleLines: [...s.consoleLines, createConsoleEntry('stderr', `${msg}\n`)]
      }))
    } finally {
      launchInFlight = undefined
      settled.resolve()
    }
  },

  stopSession: async () => {
    launchGeneration++
    const connection = currentDebugConnection()
    const sessions = Object.keys(get().sessionsById).map(Number)
    const active = get().activeSessionId
    const targets = active !== null && !sessions.includes(active) ? [active, ...sessions] : sessions
    set({
      sessionsById: {},
      activeSessionId: null,
      sessionId: null,
      status: 'idle',
      threads: [],
      activeThreadId: null,
      activeFrameId: null,
      frames: [],
      ...clearDebugFrameValues(get().watches),
      capabilities: null,
      pendingExceptionFilterChoices: null,
      supportsProgramInput: false,
      stoppedLocation: null,
      smartStep: null
    })
    if (connection) {
      await connection.release()
      return
    }
    if (isTauriNativeHost()) {
      for (const sid of targets) {
        await invokeNative('poc_debug_stop', { session: sid }).catch(() => {})
      }
    }
  },

  ...createDebugExecutionActions(set, get),
  ...createDebugEvaluationActions(set, get),
  ...createDebugDataBreakpointActions(set, get),
  ...createDebugManagementActions(set, get)
}))
