import { MiodWindowsLaunchFailedError } from '../install/miod-remote-launch-windows'
import { MiodLaunchReadinessError } from './miod-active-readiness'

/** A launch that ended a run: it never became ready, or the host reported it could not start. */
export function isMiodLaunchFailure(error: unknown): error is Error {
  return error instanceof MiodLaunchReadinessError || error instanceof MiodWindowsLaunchFailedError
}

/** Only a readiness failure had a running miod, whose death the next miod will report. */
export function miodLaunchFailureRanProcess(error: Error): boolean {
  return error instanceof MiodLaunchReadinessError
}
