// Every connector call's request and answer, told after it settles: Mio's thread status lines see
// each visible line a bot or Mio posts at this one point, whichever route posted it.
import type { ConnectorResult } from './connector-cloud-request'

export type SentConnectmioll = (
  path: string,
  body: unknown,
  result: ConnectorResult<unknown>
) => void

let installed: SentConnectmioll | null = null

export function installSentConnectmiolls(watch: SentConnectmioll | null): void {
  installed = watch
}

/** Never fails the call it is told of. */
export function noteSentConnectmioll(
  path: string,
  body: unknown,
  result: ConnectorResult<unknown>
): void {
  try {
    installed?.(path, body, result)
  } catch (error) {
    console.warn('[connector] a sent call’s watcher threw', error)
  }
}
