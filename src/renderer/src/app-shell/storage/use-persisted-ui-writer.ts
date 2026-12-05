import { useEffect, useMemo } from 'react'
import { shallow } from 'zustand/shallow'
import { useAppStore } from '../../store/index'
import {
  capturePersistedUIWriteBaseline,
  diffPersistedUIWriteFields,
  persistedUIWriteFieldsToWireUpdate,
  type PersistedUIWriteBaseline
} from '../../store/slices/ui/persisted-ui-write-baseline'

/** Protect in-flight fields from hydration reverting local flip-backs. Fold acknowledged patches only into the same baseline generation, then debounce a fresh diff for edits made during flight.
 * Rejected writes remain dirty until a new edit; never auto-retry a terminal failure. setWithAck exposes failures swallowed by web’s plain set. */
type PersistedUIWriteController = {
  activate: () => void
  send: (changed: Partial<PersistedUIWriteBaseline>) => void
  scheduleTrailing: () => void
  dispose: () => void
}

function createPersistedUIWriteController(): PersistedUIWriteController {
  let disposed = false
  let trailingTimer: number | null = null

  const scheduleTrailing = (): void => {
    if (disposed) {
      return
    }
    if (trailingTimer !== null) {
      window.clearTimeout(trailingTimer)
    }
    trailingTimer = window.setTimeout(() => {
      trailingTimer = null
      if (disposed) {
        return
      }
      const state = useAppStore.getState()
      if (Object.keys(state.persistedUIWriteInFlightCounts).length > 0) {
        return
      }
      const baseline = state.persistedUIWriteBaseline
      if (!baseline) {
        return
      }
      const trailing = diffPersistedUIWriteFields(capturePersistedUIWriteBaseline(state), baseline)
      if (Object.keys(trailing).length > 0) {
        controller.send(trailing)
      }
    }, 150)
  }

  const send = (changed: Partial<PersistedUIWriteBaseline>): void => {
    if (disposed) {
      return
    }
    const fields = Object.keys(changed) as (keyof PersistedUIWriteBaseline)[]
    const state = useAppStore.getState()
    const sentAtGeneration = state.persistedUIWriteBaselineGeneration
    state.notePersistedUIWriteStarted(fields)
    let request: Promise<void>
    try {
      // Use acknowledged writes when available; older preloads fall back to set, which web may silently reject.
      const send = window.api.ui.setWithAck ?? window.api.ui.set
      request = send(persistedUIWriteFieldsToWireUpdate(changed))
    } catch {
      // Settle even synchronous failure so fields cannot stay pinned against hydration forever.
      useAppStore.getState().notePersistedUIWriteSettled(fields, null)
      return
    }
    // Use two-argument then so an ack-handler throw cannot trigger double settlement in the rejection branch.
    request.then(
      () => {
        useAppStore.getState().notePersistedUIWriteSettled(fields, changed, { sentAtGeneration })
        scheduleTrailing()
      },
      () => {
        useAppStore.getState().notePersistedUIWriteSettled(fields, null)
        // Flush newer pending edits, not the rejected patch itself; terminal failures must not loop.
        const state = useAppStore.getState()
        const baseline = state.persistedUIWriteBaseline
        const dirty = baseline
          ? diffPersistedUIWriteFields(capturePersistedUIWriteBaseline(state), baseline)
          : {}
        const current = capturePersistedUIWriteBaseline(state)
        const changedDuringFlight = fields.some(
          (field) => !Object.is(current[field], changed[field])
        )
        const shouldRetry =
          changedDuringFlight ||
          Object.keys(dirty).some(
            (field) => !fields.includes(field as keyof PersistedUIWriteBaseline)
          )
        if (shouldRetry) {
          scheduleTrailing()
        }
      }
    )
  }

  const controller: PersistedUIWriteController = {
    activate: () => {
      disposed = false
    },
    send,
    scheduleTrailing,
    dispose: () => {
      disposed = true
      if (trailingTimer !== null) {
        window.clearTimeout(trailingTimer)
        trailingTimer = null
      }
    }
  }
  return controller
}

/** Diff against hydrated/acknowledged state so concurrent mobile/web writes cannot be overwritten by stale sibling fields (STA-5781). Main merges partial updates.
 * Keep activeView off this debounce; its tiny separate preference avoids full durable writes per navigation (#9002). */
export function usePersistedUIWriter(): void {
  const controller = useMemo(() => createPersistedUIWriteController(), [])
  useEffect(() => {
    controller.activate()
    let debounceTimer: number | null = null
    const clearDebounce = (): void => {
      if (debounceTimer !== null) {
        window.clearTimeout(debounceTimer)
        debounceTimer = null
      }
    }
    const scheduleDebouncedDiff = (ui: PersistedUIWriteBaseline): void => {
      // Diff against last hydration plus flushed writes; never echo unchanged remote fields. Read baseline via getState so broadcasts cannot rerender/rearm this debounce.
      const state = useAppStore.getState()
      const armBaseline = state.persistedUIWriteBaseline
      if (!state.persistedUIReady || !armBaseline) {
        clearDebounce()
        return
      }
      if (Object.keys(diffPersistedUIWriteFields(ui, armBaseline)).length === 0) {
        clearDebounce()
        return
      }
      clearDebounce()
      debounceTimer = window.setTimeout(() => {
        debounceTimer = null
        // Rediff at fire time for intervening broadcasts; baseline is not an effect dependency so remote traffic cannot starve the timer.
        const freshState = useAppStore.getState()
        const baseline = freshState.persistedUIWriteBaseline
        if (!baseline) {
          return
        }
        const changed = diffPersistedUIWriteFields(ui, baseline)
        if (Object.keys(changed).length === 0) {
          return
        }
        controller.send(changed)
      }, 150)
    }

    const initial = useAppStore.getState()
    let prevReady = initial.persistedUIReady
    let prevActiveView = initial.activeView
    let prevUi = capturePersistedUIWriteBaseline(initial)
    if (prevReady) {
      scheduleDebouncedDiff(prevUi)
      // activeView uses a tiny profile preference rather than the multi-MB durable writer (#9002).
      void window.api.ui.set({ activeView: prevActiveView })
    }

    const unsubscribe = useAppStore.subscribe((state) => {
      const nextReady = state.persistedUIReady
      const nextActiveView = state.activeView
      const nextUi = capturePersistedUIWriteBaseline(state)
      const uiChanged = nextReady !== prevReady || !shallow(prevUi, nextUi)
      const activeViewChanged = nextReady && (!prevReady || nextActiveView !== prevActiveView)
      prevReady = nextReady
      prevActiveView = nextActiveView
      if (uiChanged) {
        prevUi = nextUi
        scheduleDebouncedDiff(nextUi)
      }
      if (activeViewChanged) {
        void window.api.ui.set({ activeView: nextActiveView })
      }
    })

    return () => {
      unsubscribe()
      clearDebounce()
      controller.dispose()
    }
  }, [controller])
}
