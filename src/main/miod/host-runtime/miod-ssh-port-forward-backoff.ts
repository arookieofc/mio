import type {
  PortForwardEntry,
  SavedPortForward,
  UnrestoredPortForward
} from '../../../shared/remote-runtime/ssh/ssh-types'
import { forwardKey, type ForwardMapping } from '../../ssh/port-forwarding/saved-port-forward-list'

type ForwardFailure = {
  message: string
  kind: 'start' | 'exit'
  attempts: number
  retryAt: number
  startedAt?: number
}

const FORWARD_RETRY_BASE_MS = 30_000
const FORWARD_RETRY_MAX_MS = 10 * 60_000
const FORWARD_HEALTHY_MS = 5 * 60_000

export function createSshPortForwardFailureTracker(deps: {
  listLiveForwards: (targetId: string) => PortForwardEntry[]
  getSavedForwards: (targetId: string) => readonly SavedPortForward[]
}) {
  const failuresByTarget = new Map<string, Map<string, ForwardFailure>>()

  return {
    recordFailure(
      targetId: string,
      forward: ForwardMapping,
      error: unknown,
      kind: ForwardFailure['kind']
    ): void {
      let failures = failuresByTarget.get(targetId)
      if (!failures) {
        failures = new Map()
        failuresByTarget.set(targetId, failures)
      }
      const previous = failures.get(forwardKey(forward))
      const recovered =
        previous?.startedAt !== undefined && Date.now() - previous.startedAt >= FORWARD_HEALTHY_MS
      const attempts = (recovered ? 0 : (previous?.attempts ?? 0)) + 1
      failures.set(forwardKey(forward), {
        message: error instanceof Error ? error.message : String(error),
        kind,
        attempts,
        retryAt:
          Date.now() + Math.min(FORWARD_RETRY_BASE_MS * 2 ** (attempts - 1), FORWARD_RETRY_MAX_MS)
      })
    },
    recordStarted(targetId: string, forward: ForwardMapping): void {
      const failure = failuresByTarget.get(targetId)?.get(forwardKey(forward))
      if (failure) {
        failure.startedAt = Date.now()
      }
    },
    isBackingOff(targetId: string, forward: ForwardMapping): boolean {
      const failure = failuresByTarget.get(targetId)?.get(forwardKey(forward))
      return failure !== undefined && failure.retryAt > Date.now()
    },
    clearEntry(targetId: string, forward: ForwardMapping): void {
      failuresByTarget.get(targetId)?.delete(forwardKey(forward))
    },
    forgetTarget(targetId: string): void {
      failuresByTarget.delete(targetId)
    },
    clearAll(): void {
      failuresByTarget.clear()
    },
    listUnrestored(targetId: string): UnrestoredPortForward[] {
      const live = new Set(deps.listLiveForwards(targetId).map(forwardKey))
      const saved = deps.getSavedForwards(targetId)
      const failures = failuresByTarget.get(targetId)
      return saved
        .filter((forward) => !live.has(forwardKey(forward)))
        .map((forward) => {
          const failure = failures?.get(forwardKey(forward))
          return {
            ...forward,
            ...(failure ? { error: failure.message } : {}),
            ...(failure?.kind === 'exit' ? { stopped: true as const } : {})
          }
        })
    }
  }
}
