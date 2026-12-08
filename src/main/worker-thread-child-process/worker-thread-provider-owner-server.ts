import { spawnProviderOwner } from '../provider-process/provider-owner-spawn'
import {
  toErrorPayload,
  type WorkerThreadChildEvent,
  type WorkerThreadProviderOwnerSpec
} from './worker-thread-child-process-protocol'

type ProviderOwnerPort = {
  postMessage(event: WorkerThreadChildEvent): void
}

/** Spawns mio-provider-exec on the worker thread so posix_spawn never blocks Electron's main thread. */
export async function spawnWorkerThreadProviderOwner(
  port: ProviderOwnerPort,
  id: number,
  spec: WorkerThreadProviderOwnerSpec
): Promise<void> {
  return spawnProviderOwner(
    spec,
    (child, pid) => {
      if (typeof pid !== 'number') {
        port.postMessage({ type: 'provider-owner-error', id, error: toErrorPayload(pid) })
        return
      }
      // Keep the worker alive until this detached owner exits so libuv reaps it instead of leaving a zombie.
      child.once('exit', () => port.postMessage({ type: 'provider-owner-exit', id }))
      port.postMessage({ type: 'provider-owner-spawned', id, pid })
    },
    (error) => port.postMessage({ type: 'provider-owner-error', id, error: toErrorPayload(error) })
  )
}
