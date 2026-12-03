// Run the liveness probe in /bin/sh against PID and readiness markers that name no process (#51014).
import { execFileSync, spawn, type ChildProcess } from 'node:child_process'
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import {
  miodLaunchCommand,
  miodLivenessProbeCommand,
  parseMiodLiveness
} from './miod-remote-launch'
import { writeMiodPidAtomicallyCommand } from './miod-remote-pid-marker'
import { MIOD_PID_FILENAME, MIOD_READINESS_FILENAME } from './miod-remote-host-support'
import { getRemoteHostPlatform } from '../../ssh/remote-host/ssh-remote-platform'

const host = getRemoteHostPlatform('linux-x64')
let root = ''
let versionDir = ''
const children: ChildProcess[] = []
const describeOnPosix = process.platform === 'win32' ? describe.skip : describe

function probe(prefix = ''): string {
  const command = `${prefix} ${miodLivenessProbeCommand(host, versionDir)}`
  return parseMiodLiveness(execFileSync('/bin/sh', ['-c', command], { encoding: 'utf8' }))
}

function writeMarkers(pid: string): void {
  writeFileSync(join(versionDir, MIOD_PID_FILENAME), pid)
  writeFileSync(join(versionDir, MIOD_READINESS_FILENAME), '')
}

function runSlotEntry(entry: string): void {
  children.push(
    spawn(process.execPath, ['-e', 'setTimeout(() => {}, 30000)', join(versionDir, entry)], {
      stdio: 'ignore'
    })
  )
}

beforeEach(() => {
  root = mkdtempSync(join(tmpdir(), 'miod-markers-'))
  versionDir = join(root, '.mio-remote', 'miod-0.1.0+old')
  mkdirSync(versionDir, { recursive: true })
})

afterEach(() => {
  for (const child of children.splice(0)) {
    child.kill('SIGKILL')
  }
  rmSync(root, { recursive: true, force: true })
})

describeOnPosix('liveness of a slot whose markers name no PID', () => {
  it.each([
    ['zero-byte', ''],
    ['non-numeric', 'garbage']
  ])('is DEAD with a %s PID file when nothing runs the slot', (_kind, pid) => {
    writeMarkers(pid)
    expect(probe()).toBe('DEAD')
  })

  it('is DEAD with only a zero-byte readiness file left', () => {
    writeFileSync(join(versionDir, MIOD_READINESS_FILENAME), '')
    expect(probe()).toBe('DEAD')
  })

  it.each(['miod.js', 'miod-server.js'])(
    'stays UNKNOWN while a process still runs the slot %s',
    (entry) => {
      writeMarkers('')
      runSlotEntry(entry)
      expect(probe()).toBe('UNKNOWN')
    }
  )

  it('is not kept UNKNOWN by a process running another slot', () => {
    writeMarkers('')
    children.push(
      spawn(
        process.execPath,
        [
          '-e',
          'setTimeout(() => {}, 30000)',
          join(root, '.mio-remote', 'miod-0.1.0+new', 'miod.js')
        ],
        { stdio: 'ignore' }
      )
    )
    expect(probe()).toBe('DEAD')
  })

  // Without /proc the probe lists processes with ps; if that fails too it cannot prove the slot stopped.
  it.runIf(!existsSync('/proc/self/cmdline'))(
    'stays UNKNOWN when processes cannot be listed',
    () => {
      writeMarkers('')
      expect(probe('ps() { return 127; };')).toBe('UNKNOWN')
    }
  )

  // tr stands in for any cmdline read that fails while the process still exists.
  it.runIf(existsSync('/proc/self/cmdline'))(
    'stays UNKNOWN when a listed process argv cannot be read from /proc',
    () => {
      writeMarkers('')
      expect(probe('tr() { return 127; };')).toBe('UNKNOWN')
    }
  )
})

describeOnPosix('PID marker writes', () => {
  it('leaves no PID file, not an empty one, when the write fails', () => {
    const pidFile = join(versionDir, MIOD_PID_FILENAME)
    const write = writeMiodPidAtomicallyCommand('4242', '$miod_pid')
    execFileSync('/bin/sh', ['-c', `miod_pid='${pidFile}'; echo() { return 1; }; ${write} || :`])
    expect(existsSync(pidFile)).toBe(false)
    execFileSync('/bin/sh', ['-c', `miod_pid='${pidFile}'; ${write}`])
    expect(readFileSync(pidFile, 'utf8')).toBe('4242\n')
  })

  it.each(['nohup', 'setsid'] as const)(
    'the %s launch drops the old PID first and records the new one atomically',
    (detach) => {
      const command = miodLaunchCommand(
        host,
        {
          remoteInstallDir: versionDir,
          nodePath: '/usr/bin/node',
          fullVersion: '0.1.0+old',
          userDataDir: join(root, '.mio'),
          bindHost: '127.0.0.1',
          port: 0,
          activationRoot: join(root, '.mio-remote')
        },
        detach
      )
      expect(command).toContain('rm -f "$miod_pid" &&')
      expect(command).toContain(
        detach === 'nohup'
          ? writeMiodPidAtomicallyCommand('$!', '$miod_pid')
          : writeMiodPidAtomicallyCommand('$$', '$1')
      )
    }
  )
})
