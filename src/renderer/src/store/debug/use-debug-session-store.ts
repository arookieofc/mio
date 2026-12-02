import { resolveEditorHost } from '@/lib/editor/file-operations/editor-language-host'
import { create } from 'zustand'
import {
  currentDebugConnection,
  connectDebugTransport,
  invokeDebug
} from './debug-runtime-connection'
import { isTauriNativeHost, invokeNative } from '@/web/tauri-native-host'
import { installDebugEventListener } from './debug-event-bridge'
import { createDebugEvaluationActions } from './debug-session-evaluation'
import { createDebugExecutionActions } from './debug-session-execution'
import {
  createDebugSessionEventHandlers,
  pushFileBreakpoints,
  type DebugGet,
  type DebugSessionState,
  type DebugSet
} from './debug-session-lifecycle'
import {
  createDebugManagementActions,
  isMissingAdapterError,
  loadPersistedFunctionBreakpoints,
  syncStoredBreakpointsAndFilters
} from './debug-session-management'
import {
  inferAdapterForFile,
  loadPersistedBreakpoints,
  loadPersistedWatches,
  navigateToSourceLocation,
  normalizeDebugPathKey,
  resolveWorkspaceRoot,
  resolveWorkspaceRootForFile,
  savePersistedBreakpoints
} from './debug-session-paths'
import {
  createConsoleEntry,
  type DebugBreakpoint,
  type DebugSessionInfo
} from './debug-session-types'

export {
  inferAdapterForFile,
  navigateToSourceLocation,
  normalizeDebugPathKey,
  resolveWorkspaceRoot,
  resolveWorkspaceRootForFile
}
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
const persistedWatches = loadPersistedWatches()
const persistedFunctionBreakpoints = loadPersistedFunctionBreakpoints()

let launchGeneration = 0
let launchInFlight = false

function persistFileBreakpoints(
  filePath: string,
  next: DebugBreakpoint[],
  get: DebugGet,
  set: DebugSet,
  key: string
): void {
  const nextByFile = { ...get().breakpointsByFile, [key]: next }
  const nextPaths = { ...get().breakpointPathsByKey, [key]: filePath }
  if (next.length === 0) {
    delete nextByFile[key]
    delete nextPaths[key]
  }
  savePersistedBreakpoints(nextByFile, nextPaths)
  set({ breakpointsByFile: nextByFile, breakpointPathsByKey: nextPaths })
}

export const useDebugSessionStore = create<DebugSessionState>((set, get) => ({
  breakpointsByFile: persistedBreakpoints.byKey,
  breakpointPathsByKey: persistedBreakpoints.pathsByKey,
  breakpointStatesByFile: {},
  breakpointsMuted: false,
  functionBreakpoints: persistedFunctionBreakpoints,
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
  exceptionFilters: [],
  exceptionFilterChoices: {},
  watches: persistedWatches,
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
    await syncStoredBreakpointsAndFilters(get, set, pushFileBreakpoints)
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

  startSession: async (config, context) => {
    if (launchInFlight) {
      return
    }
    launchInFlight = true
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
      scopes: [],
      variablesByRef: {},
      capabilities: null,
      exceptionFilters: [],
      supportsProgramInput: false,
      stoppedLocation: null,
      smartStep: null,
      panelOpen: true,
      consoleLines: [createConsoleEntry('system', `Starting ${config.adapter}: ${config.name}\n`)]
    })
    let connection: ReturnType<typeof currentDebugConnection>
    try {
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
      const sid = await invokeDebug<number>('start', { config })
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
          name: config.name,
          adapter: config.adapter,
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
      if (!isCurrent()) {
        return
      }
      const msg = err instanceof Error ? err.message : String(err)
      set((s) => ({
        status: 'idle',
        activeSessionId: null,
        sessionId: null,
        lastError: msg,
        missingAdapterOffer:
          !connection &&
          isTauriNativeHost() &&
          (!context || resolveEditorHost(context)?.kind === 'local') &&
          isMissingAdapterError(config.adapter, msg)
            ? { adapter: config.adapter, message: msg, config }
            : null,
        consoleLines: [...s.consoleLines, createConsoleEntry('stderr', `${msg}\n`)]
      }))
    } finally {
      launchInFlight = false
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
      scopes: [],
      variablesByRef: {},
      capabilities: null,
      exceptionFilters: [],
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
  ...createDebugManagementActions(set, get)
}))
