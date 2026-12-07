import type { RuntimeDesktopWebContents } from '../../../runtime/construction/runtime-desktop-surface'
import type { DebouncedBatch } from './filesystem-watcher-batch-control'

export type WatcherWebContents = RuntimeDesktopWebContents & { id: number }

export type WatcherSubscription = {
  unsubscribe(): Promise<void>
}

export type WatchedRoot = {
  subscription: WatcherSubscription
  listeners: Map<number, WatcherWebContents>
  batch: DebouncedBatch
  // Renderer paths must use real spelling, never folded comparison keys.
  rootPath: string
}
