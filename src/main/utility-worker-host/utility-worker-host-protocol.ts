/** What callers use of a worker thread; a node Worker and a hosted one both satisfy it. */
export type HostedWorkerThread = {
  postMessage(message: unknown): void
  ref(): void
  unref(): void
  terminate(): Promise<number>
  /** Relayed bytes main has not released yet; only a hosted worker under a relay budget has any. */
  readonly unreleasedBytes?: number
  on(event: string, listener: (...args: any[]) => void): unknown
  once(event: string, listener: (...args: any[]) => void): unknown
  off(event: string, listener: (...args: any[]) => void): unknown
  removeAllListeners(event?: string): unknown
}

/** The error code a capped host throws from spawn; queues show its message as written. */
export const UTILITY_WORKER_HOST_PAUSED = 'MIO_UTILITY_WORKER_HOST_PAUSED'
