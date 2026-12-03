import { runKeyedSerializedOperation } from '../../../../shared/concurrency/keyed-serialized-operations'
import { translate } from '@/i18n/i18n'
import { currentDebugConnection, invokeDebug } from './debug-runtime-connection'
import { captureDebugFrame, type DebugGet, type DebugSet } from './debug-session-lifecycle'
import type {
  DataBreakpointAccess,
  DebugBreakpointState,
  DebugDataBreakpoint
} from './debug-session-types'

type DataBreakpointTarget = {
  description: string
  accessTypes: (DataBreakpointAccess | null)[]
  arm: (accessType: DataBreakpointAccess | null) => Promise<void>
}

export type DebugDataBreakpointActions = {
  inspectDataBreakpoint: (
    container: number,
    name: string,
    label: string
  ) => Promise<DataBreakpointTarget>
  removeDataBreakpoint: (session: number, dataId: string) => Promise<void>
  syncDataBreakpoints: (clear?: boolean) => Promise<void>
}

function changedFrameMessage() {
  return translate(
    'ideDataBreakpoints.changed',
    'The paused frame changed. Select the variable again.'
  )
}

export function createDebugDataBreakpointActions(
  set: DebugSet,
  get: DebugGet
): DebugDataBreakpointActions {
  const queues = new Map<string, Promise<void>>()
  const update = (
    session: number,
    change: (list: DebugDataBreakpoint[]) => DebugDataBreakpoint[],
    current = () => true
  ) => {
    const connection = currentDebugConnection()
    const live = () =>
      currentDebugConnection() === connection && Boolean(get().sessionsById[session])
    return runKeyedSerializedOperation(queues, String(session), async () => {
      if (!live()) {
        return
      }
      if (!current()) {
        if (get().activeSessionId === session) {
          set({
            lastError: changedFrameMessage()
          })
        }
        return
      }
      const previous = get().sessionsById[session].dataBreakpoints ?? []
      const next = change(previous)
      if (!next.length && !previous.length) {
        return
      }
      const apply = (dataBreakpoints: DebugDataBreakpoint[], lastError?: string) => {
        if (!live()) {
          return
        }
        set((s) => ({
          sessionsById: {
            ...s.sessionsById,
            [session]: { ...s.sessionsById[session], dataBreakpoints }
          },
          ...(lastError ? { lastError } : {})
        }))
      }
      try {
        const enabled = !get().breakpointsMuted
        const states = await invokeDebug<DebugBreakpointState[]>('set_session_data_breakpoints', {
          session,
          breakpoints: next.map(({ dataId, accessType }) => ({ dataId, accessType, enabled }))
        })
        apply(
          next.map((entry, i) => ({
            ...entry,
            muted: !enabled,
            verified: Boolean(states[i]?.verified),
            message: states[i]?.message
          }))
        )
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err)
        // A lost reply may have applied. Keep every potentially armed id removable.
        const possible = new Map([...previous, ...next].map((entry) => [entry.dataId, entry]))
        apply(
          [...possible.values()].map((entry) => ({
            ...entry,
            muted: false,
            verified: false,
            message
          })),
          message
        )
      }
    })
  }

  return {
    inspectDataBreakpoint: async (container, name, label) => {
      const { activeSessionId: session, activeFrameId: frameId, status, capabilities } = get()
      const connection = currentDebugConnection()
      const frameCurrent = captureDebugFrame(get)
      const current = () => connection === currentDebugConnection() && frameCurrent()
      if (
        session === null ||
        frameId === null ||
        status !== 'stopped' ||
        !capabilities?.sessionDataBreakpoints ||
        connection?.supportsDataBreakpoints === false
      ) {
        throw new Error(changedFrameMessage())
      }
      const { dataId, description, accessTypes } = await invokeDebug<{
        dataId: string | null
        description: string
        accessTypes: string[]
      }>('data_breakpoint_info', { session, container, name, frameId })
      if (!current()) {
        throw new Error(changedFrameMessage())
      }
      const modes = accessTypes.filter(
        (access): access is DataBreakpointAccess =>
          access === 'read' || access === 'write' || access === 'readWrite'
      )
      return {
        description,
        accessTypes: dataId ? (accessTypes.length ? modes : [null]) : [],
        arm: async (accessType) => {
          if (!dataId || currentDebugConnection() !== connection) {
            return
          }
          await update(
            session,
            (list) => [
              ...list.filter((entry) => entry.dataId !== dataId),
              { dataId, label, accessType, verified: false }
            ],
            current
          )
        }
      }
    },
    removeDataBreakpoint: (session, dataId) =>
      update(session, (list) => list.filter((entry) => entry.dataId !== dataId)),
    syncDataBreakpoints: async (clear = false) => {
      await Promise.all(
        Object.values(get().sessionsById)
          .filter((session) => session.dataBreakpoints?.length || queues.has(String(session.id)))
          .map((session) => update(session.id, (list) => (clear ? [] : list)))
      )
    }
  }
}
