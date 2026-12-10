import type { Event as WatcherEvent } from '@parcel/watcher'
import type { WatcherEventBatchState } from './filesystem-watcher-event-batch'

export type DebouncedBatch = {
  events: WatcherEvent[]
  overflowed: boolean
  timer: ReturnType<typeof setTimeout> | null
  lastFlushAt: number
  flushInFlight: boolean
  flushQueued: boolean
  /** Events taken by the flush still statting; it sends only to the listeners left when it finishes. */
  flushing: WatcherEventBatchState | null
  cancelled: boolean
  statAbortController: AbortController
}
