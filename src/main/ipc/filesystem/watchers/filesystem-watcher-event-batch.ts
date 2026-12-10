import type { Event as WatcherEvent } from '@parcel/watcher'
import { MAX_BUFFERED_FILE_WATCH_EVENTS } from '../../../../shared/file-watch/filesystem-watch-event-buffer'

export const MAX_BATCHED_WATCHER_EVENTS = MAX_BUFFERED_FILE_WATCH_EVENTS

export type WatcherEventBatchState = {
  events: WatcherEvent[]
  overflowed: boolean
}
