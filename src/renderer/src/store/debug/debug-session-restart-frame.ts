import { currentDebugConnection, hasDebugTransport, invokeDebug } from './debug-runtime-connection'
import { clearDebugFrameValues, type DebugGet, type DebugSet } from './debug-session-lifecycle'

export async function restartSelectedFrame(get: DebugGet, set: DebugSet): Promise<void> {
  const { activeSessionId, activeFrameId, capabilities, status, sessionsById, restartingFrame } =
    get()
  if (
    status !== 'stopped' ||
    !capabilities?.restartFrame ||
    restartingFrame ||
    activeSessionId === null ||
    activeFrameId === null ||
    !hasDebugTransport()
  ) {
    return
  }
  const session = sessionsById[activeSessionId]
  const connection = currentDebugConnection()
  if (!session?.stop || (connection && session.stop.stopSequence === undefined)) {
    return
  }
  const sameStop = () => {
    const live = get()
    return (
      live.status === 'stopped' &&
      live.activeSessionId === activeSessionId &&
      live.sessionsById[activeSessionId]?.stop === session.stop &&
      currentDebugConnection() === connection
    )
  }
  set({ restartingFrame: true, lastError: null, smartStep: null })
  try {
    await invokeDebug('restart_frame', {
      session: activeSessionId,
      frameId: activeFrameId,
      ...(connection && { stopSequence: session.stop.stopSequence })
    })
    if (sameStop()) {
      set((live) => ({
        status: 'running',
        frames: [],
        activeFrameId: null,
        stoppedLocation: null,
        ...clearDebugFrameValues(live.watches)
      }))
    }
  } catch (error) {
    if (sameStop()) {
      set({ lastError: error instanceof Error ? error.message : String(error) })
    }
  } finally {
    set({ restartingFrame: false })
  }
}
