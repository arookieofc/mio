import { invokeDebug, hasDebugTransport } from './debug-runtime-connection'
import { isSessionFile, sessionFileKey } from './debug-file-owner'
import type { OpenIdeaEditorContext } from '@/lib/editor/file-operations/editor-language-host'
import type { DebugEventBridgeHandlers } from './debug-event-bridge'
import type { DebugDataBreakpointActions } from './debug-data-breakpoints'
import type { DebugManagementState } from './debug-session-management'
import { normalizeDebugPathKey } from './debug-session-paths'
import {
  createConsoleEntry,
  type DebugBreakpoint,
  type DebugBreakpointState,
  type DebugCapabilities,
  type DebugConsoleEntry,
  type DebugEvalContext,
  type DebugLaunchConfig,
  type DebugScope,
  type DebugSessionInfo,
  type DebugSessionStatus,
  type DebugSmartStepState,
  type DebugStackFrame,
  type DebugThreadInfo,
  type DebugVariable,
  type DebugWatchEntry
} from './debug-session-types'

type DebugCoreSessionState = {
  selectedLaunchPresets: Record<string, string>
  selectLaunchPreset: (workspace: string, id: string) => void
  breakpointsByFile: Record<string, DebugBreakpoint[]>
  breakpointPathsByKey: Record<string, string>
  breakpointStatesByFile: Record<string, DebugBreakpointState[]>
  breakpointsMuted: boolean
  sessionsById: Record<number, DebugSessionInfo>
  activeSessionId: number | null
  sessionId: number | null
  status: DebugSessionStatus
  threads: DebugThreadInfo[]
  activeThreadId: number | null
  activeFrameId: number | null
  frames: DebugStackFrame[]
  scopes: DebugScope[]
  variablesByRef: Record<number, DebugVariable[]>
  capabilities: DebugCapabilities | null
  pendingExceptionFilterChoices: Record<string, boolean> | null
  exceptionFilterChoices: Record<string, boolean>
  watches: DebugWatchEntry[]
  supportsProgramInput: boolean
  stoppedLocation: { fileKey: string; filePath: string; line: number } | null
  smartStep: DebugSmartStepState | null
  consoleLines: DebugConsoleEntry[]
  lastError: string | null
  panelOpen: boolean
  setPanelOpen: (open: boolean) => void
  setBreakpointsMuted: (muted: boolean) => Promise<void>
  toggleBreakpoint: (filePath: string, line1Based: number, key?: string) => Promise<void>
  updateBreakpoint: (
    filePath: string,
    line1Based: number,
    patch: Partial<Omit<DebugBreakpoint, 'line'>>,
    key?: string
  ) => Promise<void>
  removeBreakpoint: (filePath: string, line1Based: number, key?: string) => Promise<void>
  remapFileBreakpoints: (filePath: string, next: DebugBreakpoint[], key?: string) => void
  startSession: (config: DebugLaunchConfig, context?: OpenIdeaEditorContext) => Promise<void>
  stopSession: () => Promise<void>
  selectSession: (sessionId: number) => Promise<void>
  selectThread: (threadId: number) => Promise<void>
  resume: () => Promise<void>
  pause: () => Promise<void>
  stepOver: () => Promise<void>
  stepInto: () => Promise<void>
  stepOut: () => Promise<void>
  runToCursor: (
    filePath: string,
    line1Based: number,
    force?: boolean,
    key?: string
  ) => Promise<void>
  startSmartStepInto: (
    lineContext?: { fileKey: string; line: number; text: string } | null
  ) => Promise<void>
  selectSmartStepIndex: (index: number) => void
  chooseSmartStepTarget: (targetId?: number) => Promise<void>
  cancelSmartStep: () => void
  selectFrame: (frameId: number, navigate?: boolean) => Promise<void>
  expandVariables: (reference: number) => Promise<void>
  setVariable: (
    container: number,
    name: string,
    value: string,
    evaluateName?: string | null
  ) => Promise<void>
  evaluateIn: (expression: string, context?: DebugEvalContext) => Promise<DebugVariable>
  evaluateExpression: (expression: string) => Promise<void>
  sendProgramInput: (text: string) => Promise<void>
  setExceptionFilter: (filterId: string, enabled: boolean) => Promise<void>
  addWatch: (expression: string) => Promise<void>
  removeWatch: (id: string) => void
  refreshWatches: () => Promise<void>
  clearConsole: () => void
}

export type DebugSessionState = DebugCoreSessionState &
  DebugManagementState &
  DebugDataBreakpointActions

export function selectActiveDebugSession(state: DebugSessionState) {
  return state.activeSessionId === null ? undefined : state.sessionsById[state.activeSessionId]
}

export type DebugSet = (
  partial: Partial<DebugSessionState> | ((s: DebugSessionState) => Partial<DebugSessionState>)
) => void
export type DebugGet = () => DebugSessionState

export function clearDebugFrameValues(watches: DebugWatchEntry[]) {
  return {
    scopes: [],
    variablesByRef: {},
    watches: watches.map(({ id, expression }) => ({ id, expression }))
  }
}

export function captureDebugFrame(get: DebugGet): () => boolean {
  const { activeSessionId, activeFrameId, frames, status } = get()
  return () => {
    const state = get()
    return (
      state.activeSessionId === activeSessionId &&
      state.activeFrameId === activeFrameId &&
      state.frames === frames &&
      state.status === status
    )
  }
}

export async function pushFileBreakpoints(
  filePath: string,
  next: DebugBreakpoint[],
  set: DebugSet,
  muted = false,
  key = normalizeDebugPathKey(filePath)
): Promise<void> {
  if (!hasDebugTransport() || !isSessionFile(filePath, key)) {
    return
  }
  const payload = muted ? next.map((bp) => ({ ...bp, enabled: false })) : next
  try {
    const states = await invokeDebug<DebugBreakpointState[]>('set_breakpoints', {
      path: filePath,
      breakpoints: payload
    })
    set((s) => ({ breakpointStatesByFile: { ...s.breakpointStatesByFile, [key]: states } }))
  } catch (err) {
    set({ lastError: err instanceof Error ? err.message : String(err) })
  }
}

export function createDebugSessionEventHandlers(
  get: DebugGet,
  set: DebugSet
): DebugEventBridgeHandlers {
  return {
    getActiveSessionId: () => get().activeSessionId,
    hasSession: (sid) => sid in get().sessionsById,
    onStarted: (sid, name, adapter, parent) =>
      set((s) => {
        const info: DebugSessionInfo = {
          id: sid,
          name,
          adapter,
          parent: parent ?? null,
          status: 'running'
        }
        const nextActive = s.activeSessionId === null ? sid : s.activeSessionId
        return {
          sessionsById: { ...s.sessionsById, [sid]: info },
          activeSessionId: nextActive,
          sessionId: nextActive
        }
      }),
    appendConsole: (entry) =>
      set((s) => ({ consoleLines: [...s.consoleLines.slice(-399), entry] })),
    onProgramInput: (sid) =>
      set((s) => {
        const existing = s.sessionsById[sid]
        const sessionsById = existing
          ? { ...s.sessionsById, [sid]: { ...existing, supportsProgramInput: true } }
          : s.sessionsById
        return {
          sessionsById,
          supportsProgramInput: sid === s.activeSessionId ? true : s.supportsProgramInput
        }
      }),
    onBreakpointsChanged: (path, states) =>
      set((s) => ({
        breakpointStatesByFile: {
          ...s.breakpointStatesByFile,
          [sessionFileKey(path)]: states
        }
      })),
    onExceptionFilters: (sid, exceptionFilters) =>
      set((s) => {
        const session = s.sessionsById[sid]
        return session
          ? { sessionsById: { ...s.sessionsById, [sid]: { ...session, exceptionFilters } } }
          : {}
      }),
    onContinued: (sid) =>
      set((s) => {
        const existing = s.sessionsById[sid]
        const sessionsById = existing
          ? {
              ...s.sessionsById,
              [sid]: { ...existing, status: 'running' as const, stop: undefined }
            }
          : s.sessionsById
        if (sid !== s.activeSessionId) {
          return { sessionsById }
        }
        return {
          sessionsById,
          status: 'running',
          frames: [],
          activeFrameId: null,
          stoppedLocation: null,
          smartStep: null,
          ...clearDebugFrameValues(s.watches)
        }
      }),
    onThreadChanged: (sid, threads) => {
      if (sid === get().activeSessionId) {
        set({ threads })
      }
    },
    onTerminated: (sid, exitCode) =>
      set((s) => {
        const nextSessions = { ...s.sessionsById }
        delete nextSessions[sid]
        const remaining = Object.values(nextSessions)
        const nextLines =
          exitCode !== undefined
            ? [...s.consoleLines, createConsoleEntry('system', `Process exited (${exitCode})\n`)]
            : s.consoleLines
        if (remaining.length > 0) {
          const nextActive =
            s.activeSessionId === sid ? (remaining.at(-1)?.id ?? null) : s.activeSessionId
          const nextInfo = nextActive !== null ? nextSessions[nextActive] : undefined
          return {
            sessionsById: nextSessions,
            activeSessionId: nextActive,
            sessionId: nextActive,
            status: nextInfo?.status ?? s.status,
            supportsProgramInput: Boolean(nextInfo?.supportsProgramInput),
            smartStep: null,
            consoleLines: nextLines
          }
        }
        return {
          sessionsById: {},
          activeSessionId: null,
          sessionId: null,
          status: 'terminated',
          threads: [],
          activeThreadId: null,
          activeFrameId: null,
          frames: [],
          ...clearDebugFrameValues(s.watches),
          capabilities: null,
          pendingExceptionFilterChoices: null,
          supportsProgramInput: false,
          stoppedLocation: null,
          smartStep: null,
          consoleLines: nextLines
        }
      }),
    onStopped: async ({ sessionId, stop, threads, frames, capabilities }) => {
      const top = frames[0]
      set((s) => {
        const existing = s.sessionsById[sessionId]
        const sessionsById = existing
          ? { ...s.sessionsById, [sessionId]: { ...existing, status: 'stopped' as const, stop } }
          : s.sessionsById
        return {
          sessionsById,
          activeSessionId: sessionId,
          sessionId,
          status: 'stopped',
          threads,
          activeThreadId: stop.threadId,
          activeFrameId: top?.id ?? null,
          frames,
          ...clearDebugFrameValues(s.watches),
          capabilities: capabilities ?? s.capabilities,
          supportsProgramInput: Boolean(sessionsById[sessionId]?.supportsProgramInput),
          smartStep: null,
          stoppedLocation: null
        }
      })
      if (top) {
        await get().selectFrame(top.id)
      }
    },
    onError: (lastError) => set({ lastError })
  }
}
