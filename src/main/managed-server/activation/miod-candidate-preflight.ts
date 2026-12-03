import { errorMessage } from '../../../shared/errors/error-message'
import {
  MiodPreflightUnansweredError,
  preflightInstalledMiod
} from '../install/miod-remote-preflight'

type MiodCandidatePreflightFailure = {
  // A failed preflight is remembered as host incompatibility; an unanswered one is retried next connect.
  code: 'miod_candidate_preflight_failed' | 'miod_candidate_preflight_unanswered'
  failure: string
}

/** Preflight before any stop; asked to, the candidate also names the daemon generations under the served data root. */
export async function preflightMiodCandidate(
  options: Omit<Parameters<typeof preflightInstalledMiod>[0], 'probeDaemonsUnder'> & {
    userDataDir: string
  },
  probeDaemons: boolean
): Promise<{ hostDaemonProtocols: readonly number[] | undefined } | MiodCandidatePreflightFailure> {
  try {
    const answer = await preflightInstalledMiod({
      ...options,
      ...(probeDaemons ? { probeDaemonsUnder: options.userDataDir } : {})
    })
    return { hostDaemonProtocols: answer.liveDaemonProtocols ?? undefined }
  } catch (error) {
    options.signal?.throwIfAborted()
    return {
      code:
        error instanceof MiodPreflightUnansweredError
          ? 'miod_candidate_preflight_unanswered'
          : 'miod_candidate_preflight_failed',
      failure: `Candidate profile preflight failed; the incumbent was not stopped: ${errorMessage(error)}`
    }
  }
}
