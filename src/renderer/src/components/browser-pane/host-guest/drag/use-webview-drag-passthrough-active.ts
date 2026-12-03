import { useSyncExternalStore } from 'react'
import {
  isWebviewDragPassthroughActive,
  isWebviewGesturePassthroughActive,
  registerWebviewDragPassthroughSurface
} from './webview-drag-passthrough'

function subscribe(onStoreChange: () => void): () => void {
  return registerWebviewDragPassthroughSurface(onStoreChange)
}

/** Guest focus blurs the embedder and aborts renderer drags; panes use this state to defer guest effects. */
export function useWebviewDragPassthroughActive(
  enabled = true,
  { includeNative = true }: { includeNative?: boolean } = {}
): boolean {
  const readActive = includeNative
    ? isWebviewDragPassthroughActive
    : isWebviewGesturePassthroughActive
  return useSyncExternalStore(
    enabled ? subscribe : subscribeNever,
    enabled ? readActive : readInactive,
    readInactive
  )
}

const subscribeNever = (): (() => void) => () => {}
const readInactive = (): boolean => false
