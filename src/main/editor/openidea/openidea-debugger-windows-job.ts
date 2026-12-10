import { windowsJobObjectApi } from '../../windows/windows-job-object'

/** Assign before the stdio handshake starts any adapters. Joining afterward misses existing children. */
export function ownWindowsOpenIdeaDebugger(pid: number | undefined): (() => boolean) | undefined {
  if (process.platform !== 'win32' || pid === undefined) {
    return undefined
  }
  const api = windowsJobObjectApi()
  if (!api) {
    return undefined
  }
  let job: unknown
  const terminate = () => {
    try {
      return job != null && api.terminateJob(job)
    } catch {
      return false
    }
  }
  try {
    job = api.createKillOnCloseJob()
    // libuv retains a handle to the newly spawned child in this turn.
    if (job != null && api.assignProcessToJob(job, pid)) {
      return terminate
    }
  } catch {
    // Older Windows host jobs may forbid nesting.
  }
  terminate()
  return undefined
}
