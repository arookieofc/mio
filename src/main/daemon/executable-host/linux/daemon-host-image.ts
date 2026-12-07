// Missing AppImage files can cause SIGBUS on later page faults; severed does not prove process death.
// Probe proc metadata rather than traversing potentially wedged FUSE mounts.
import { lstat, readFile, readlink } from 'node:fs/promises'
import type { ParsedDaemonPid } from '../../endpoint/identity/daemon-pid-file-parse'
import { parseLinuxStartTicks } from '../../../agent-hooks/installation/locking/managed-hook-owner-identity'
import { isFuseMountPoint } from './daemon-appimage-launch'
import { appImageEphemeralRootOf } from '../../../../shared/desktop-distribution/appimage/appimage-ephemeral-root'

export type DaemonHostImageVerdict = 'intact' | 'severed' | 'unknown' | 'not-ephemeral'

export type DaemonHostImageInspection = {
  verdict: DaemonHostImageVerdict
  pid: number | null
  linuxStartTicks: string | null
  bootId: string | null
}

export type DaemonHostImageProc = {
  readlink(path: string): string | Promise<string>
  readFile(path: string): string | Promise<string>
  /** Tests entry existence; ENOENT and ENOTDIR mean absent, other errors propagate. */
  exists(path: string): boolean | Promise<boolean>
}

const linuxProc: DaemonHostImageProc = {
  readlink: (path) => readlink(path),
  readFile: (path) => readFile(path, 'utf8'),
  exists: async (path) => {
    try {
      await lstat(path)
      return true
    } catch (error) {
      if (hasErrorCode(error, 'ENOENT') || hasErrorCode(error, 'ENOTDIR')) {
        return false
      }
      throw error
    }
  }
}

const DELETED_SUFFIX = ' (deleted)'

export async function inspectDaemonHostImage(
  record: ParsedDaemonPid | null,
  options: { proc?: DaemonHostImageProc; platform?: NodeJS.Platform } = {}
): Promise<DaemonHostImageInspection> {
  const unknown = (): DaemonHostImageInspection => ({
    verdict: 'unknown',
    pid: record?.pid ?? null,
    linuxStartTicks: record?.linuxStartTicks ?? null,
    bootId: record?.bootId ?? null
  })
  if ((options.platform ?? process.platform) !== 'linux') {
    return { ...unknown(), verdict: 'not-ephemeral' }
  }
  if (!record || !record.linuxStartTicks || !record.bootId) {
    return unknown()
  }
  const proc = options.proc ?? linuxProc
  const result = (verdict: DaemonHostImageVerdict): DaemonHostImageInspection => ({
    ...unknown(),
    verdict
  })
  try {
    // Reject PID reuse before inspecting the daemon's image.
    const [statContent, bootIdRaw] = await Promise.all([
      proc.readFile(`/proc/${record.pid}/stat`),
      proc.readFile('/proc/sys/kernel/random/boot_id')
    ])
    const startTicks = parseLinuxStartTicks(statContent)
    const bootId = bootIdRaw.trim()
    if (startTicks !== record.linuxStartTicks || bootId !== record.bootId) {
      return unknown()
    }
    const executable = await proc.readlink(`/proc/${record.pid}/exe`)
    const deleted = executable.endsWith(DELETED_SUFFIX)
    const path = deleted ? executable.slice(0, -DELETED_SUFFIX.length) : executable
    const ephemeralOrigin = [record.spawnerExecPath, record.entryPath, path].some(
      (candidate) => candidate !== null && appImageEphemeralRootOf(candidate) !== null
    )
    if (!ephemeralOrigin) {
      return result('not-ephemeral')
    }
    const root = appImageEphemeralRootOf(path)
    if (root?.kind === 'mount') {
      const mounted = isFuseMountPoint(
        await proc.readFile(`/proc/${record.pid}/mountinfo`),
        root.path
      )
      return result(mounted && !deleted ? 'intact' : 'severed')
    }
    if (deleted) {
      return result(root ? 'severed' : 'not-ephemeral')
    }
    // Lazy unmounts can leave an executable path relative to the detached root, such as /mio.
    const resolves = await proc.exists(`/proc/${record.pid}/root${path}`)
    if (root) {
      return result(resolves ? 'intact' : 'severed')
    }
    return result(resolves ? 'not-ephemeral' : 'severed')
  } catch {
    // Unreadable proc evidence cannot establish image loss.
    return unknown()
  }
}

function hasErrorCode(error: unknown, code: string): boolean {
  return error instanceof Error && 'code' in error && error.code === code
}
