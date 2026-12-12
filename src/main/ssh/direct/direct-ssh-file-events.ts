import type { FsChangeEvent } from '../../../shared/file-watch/filesystem-change-event'
import { directConnection } from './direct-ssh-workspace'

const watchers = new Map<string, Set<(events: FsChangeEvent[]) => void>>()

export function watchDirectFiles(
  id: string,
  root: string,
  callback: (events: FsChangeEvent[]) => void
) {
  directConnection(id)
  const key = JSON.stringify([id, root])
  const listeners = watchers.get(key) ?? new Set()
  listeners.add(callback)
  watchers.set(key, listeners)
  return async () => {
    listeners.delete(callback)
    if (!listeners.size) {
      watchers.delete(key)
    }
  }
}

export function notifyDirectFiles(
  id: string,
  root: string,
  event: FsChangeEvent = { kind: 'overflow', absolutePath: root }
) {
  watchers.get(JSON.stringify([id, root]))?.forEach((listener) => listener([event]))
}
