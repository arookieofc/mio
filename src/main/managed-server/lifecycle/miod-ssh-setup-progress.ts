import type { SshManagedServerStatus } from '../../../shared/remote-runtime/ssh/ssh-types'
import type { MiodHostTransport } from '../install/miod-host-transport'

type SetupStatus = Extract<SshManagedServerStatus, { kind: 'setting-up' }>
export type ReportSetup = (status: SetupStatus) => void

// Scope the watchdog to deployment transfers. Other users of this SSH session may still be active.
export function trackSshSetup(
  connection: MiodHostTransport,
  signal: AbortSignal,
  report: ReportSetup
) {
  const stalled = new AbortController()
  // Leave time for cleanup before the desktop's 15-minute connect request expires.
  const deadline = AbortSignal.timeout(14 * 60_000)
  const setupSignal = AbortSignal.any([signal, stalled.signal, deadline])
  let uploadedBytes = 0
  let lastReport = 0
  const transfer = async (run: (progress: (bytes: number) => void) => Promise<void>) => {
    if (connection.usesSystemSshTransport()) {
      return run(() => {})
    }
    const timer = setTimeout(() => stalled.abort(), 60_000)
    try {
      await run((bytes) => {
        if (setupSignal.aborted) {
          return
        }
        timer.refresh()
        uploadedBytes += bytes
        const now = Date.now()
        if (now - lastReport >= 1_000) {
          lastReport = now
          report({ kind: 'setting-up', phase: 'deploying', uploadedBytes })
        }
      })
    } finally {
      clearTimeout(timer)
    }
  }
  const transport: MiodHostTransport = {
    installLockWaitMs: 30_000,
    getTarget: () => connection.getTarget(),
    getConnectGeneration: () => connection.getConnectGeneration(),
    usesSystemSshTransport: () => connection.usesSystemSshTransport(),
    exec: (command, options) => connection.exec(command, options),
    execWithClosedStdin: connection.execWithClosedStdin?.bind(connection),
    uploadDirectory: (local, remote, options) =>
      transfer((onSftpProgress) =>
        connection.uploadDirectory(local, remote, { ...options, onSftpProgress })
      ),
    writeFile: (remote, contents, options) =>
      transfer(() => connection.writeFile(remote, contents, options))
  }
  return { transport, signal: setupSignal, stalled: stalled.signal }
}
