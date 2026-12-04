import { isSessionFile, sessionFileKey } from './debug-file-owner'
import { hasDebugTransport, invokeDebug } from './debug-runtime-connection'
import type { DebugGet, DebugSessionState, DebugSet } from './debug-session-lifecycle'
import { normalizeDebugPathKey, persistFileBreakpoints } from './debug-session-paths'
import type { DebugBreakpoint, DebugBreakpointState } from './debug-session-types'

type DebugLineBreakpointActions = Pick<
  DebugSessionState,
  'toggleBreakpoint' | 'updateBreakpoint' | 'removeBreakpoint' | 'remapFileBreakpoints'
>

export async function pushFileBreakpoints(
  filePath: string,
  next: DebugBreakpoint[],
  set: DebugSet,
  muted = false,
  key = normalizeDebugPathKey(filePath)
): Promise<boolean> {
  if (!hasDebugTransport() || !isSessionFile(filePath, key)) {
    return false
  }
  const payload = next.map(({ temporary: _temporary, ...bp }) => ({
    ...bp,
    enabled: bp.enabled && !muted
  }))
  try {
    const states = await invokeDebug<DebugBreakpointState[]>('set_breakpoints', {
      path: filePath,
      breakpoints: payload
    })
    set((s) => ({ breakpointStatesByFile: { ...s.breakpointStatesByFile, [key]: states } }))
    return true
  } catch (err) {
    set({ lastError: err instanceof Error ? err.message : String(err) })
    return false
  }
}

export function createDebugLineBreakpointActions(
  set: DebugSet,
  get: DebugGet
): DebugLineBreakpointActions {
  const write = async (filePath: string, next: DebugBreakpoint[], key: string) => {
    persistFileBreakpoints(filePath, next, get, set, key)
    await pushFileBreakpoints(filePath, next, set, get().breakpointsMuted, key)
  }
  return {
    toggleBreakpoint: (filePath, line, key = normalizeDebugPathKey(filePath), options) => {
      const current = get().breakpointsByFile[key] ?? []
      const next = current.some((bp) => bp.line === line)
        ? current.filter((bp) => bp.line !== line)
        : [
            ...current,
            { line, enabled: true, ...(options?.temporary && { temporary: true }) }
          ].sort((a, b) => a.line - b.line)
      return write(filePath, next, key)
    },
    updateBreakpoint: (filePath, line, patch, key = normalizeDebugPathKey(filePath)) =>
      write(
        filePath,
        (get().breakpointsByFile[key] ?? []).map((bp) =>
          bp.line === line ? { ...bp, ...patch } : bp
        ),
        key
      ),
    removeBreakpoint: (filePath, line, key = normalizeDebugPathKey(filePath)) =>
      write(
        filePath,
        (get().breakpointsByFile[key] ?? []).filter((bp) => bp.line !== line),
        key
      ),
    remapFileBreakpoints: (filePath, next, key = normalizeDebugPathKey(filePath)) => {
      void write(filePath, next, key)
    }
  }
}

export function consumeTemporaryBreakpoint(
  get: DebugGet,
  set: DebugSet,
  filePath: string,
  stoppedLine: number,
  isCurrent: () => boolean
): Promise<void> | undefined {
  const key = sessionFileKey(filePath)
  const state = get()
  if (state.breakpointsMuted || !isSessionFile(filePath, key)) {
    return
  }
  const breakpoints = state.breakpointsByFile[key] ?? []
  const verified = state.breakpointStatesByFile[key]
  const hits = breakpoints.filter((bp, index) => {
    const resolved = verified?.length === breakpoints.length ? verified[index] : undefined
    const line = resolved?.verified ? resolved.line : bp.line
    return bp.enabled && !bp.logMessage?.trim() && line === stoppedLine
  })
  const hit = hits[0]
  if (hits.length !== 1 || !hit.temporary) {
    return undefined
  }
  const path = state.breakpointPathsByKey[key] ?? filePath
  const next = breakpoints.filter((bp) => bp !== hit)
  return pushFileBreakpoints(path, next, set, false, key).then((acknowledged) => {
    if (acknowledged && isCurrent() && get().breakpointsByFile[key] === breakpoints) {
      persistFileBreakpoints(path, next, get, set, key)
    }
  })
}
