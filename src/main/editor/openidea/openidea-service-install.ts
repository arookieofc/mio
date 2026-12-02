import { runProcess } from '@orca/process-host'
import { access, mkdir, mkdtemp, rename, rm } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import { getAppEnvironment } from '../../../shared/app-lifecycle/app-environment'
import {
  OPENIDEA_PROTOCOL,
  OPENIDEA_REVISION,
  openIdeaCargoInstallArgs
} from '../../../shared/editor/openidea-distribution'
import { stripAnsiEscapeSequences } from '../../../shared/terminal/protocol/escape/ansi-escape-sequences'
import type { ServiceInstallMethod } from '../../../shared/rpc-contract/editor/openidea-tools'
import { stageOpenIdeaPrebuild } from './openidea-service-prebuild'
import { installedOpenIdeaPath, refreshOpenIdeaExecutable } from './openidea-server'

let shutdown: AbortController | undefined

function hostShutdownSignal() {
  if (!shutdown) {
    const controller = new AbortController()
    getAppEnvironment().onWillQuit(() => controller.abort())
    shutdown = controller
  }
  return shutdown.signal
}

async function buildOpenIdeaService(
  install: string,
  cwd: string,
  signal: AbortSignal,
  progress: (line: string) => void
) {
  const cargoName = process.platform === 'win32' ? 'cargo.exe' : 'cargo'
  const cargoHome = process.env.CARGO_HOME || join(getAppEnvironment().getPath('home'), '.cargo')
  const rustupCargo = join(cargoHome, 'bin', cargoName)
  const program =
    process.env.CARGO ||
    (await access(rustupCargo).then(
      () => rustupCargo,
      () => cargoName
    ))
  const spec = {
    program,
    cwd,
    signal,
    maxOutputBytes: 8192,
    detached: process.platform !== 'win32',
    terminationBarrier: 'wait-for-posix-group' as const
  }
  const info = await runProcess({ ...spec, args: ['-Vv'] })
  signal.throwIfAborted()
  const triple = /^host: ([a-zA-Z0-9_.-]+)\s*$/m.exec(info.stdout)?.[1]
  if (info.code !== 0 || !triple) {
    throw new Error(info.stderr.trim() || 'Cargo could not identify its host toolchain.')
  }
  const env = { ...process.env }
  const targetDir = env.CARGO_TARGET_DIR
    ? join(env.CARGO_TARGET_DIR, OPENIDEA_REVISION)
    : join(cwd, 'target')
  env.CARGO_TARGET_DIR = targetDir
  env.CARGO_BUILD_BUILD_DIR = env.CARGO_BUILD_BUILD_DIR
    ? join(env.CARGO_BUILD_BUILD_DIR, OPENIDEA_REVISION)
    : targetDir
  const build = await runProcess(
    {
      ...spec,
      env,
      args: openIdeaCargoInstallArgs(install, triple),
      timeoutMs: null,
      onStderr: (chunk) => {
        const line = stripAnsiEscapeSequences(chunk.toString())
          .trim()
          .split(/[\r\n]+/)
          .at(-1)
        if (line) {
          progress(line.slice(-2048))
        }
      }
    },
    'tail'
  )
  signal.throwIfAborted()
  if (build.code !== 0) {
    throw new Error(
      stripAnsiEscapeSequences(build.stderr).trim() || 'Cargo could not build the IDE service.'
    )
  }
}

export async function installOpenIdeaService(
  method: ServiceInstallMethod,
  cancel: AbortSignal,
  progress: (line: string) => void
) {
  const binary = installedOpenIdeaPath()
  if (!binary) {
    throw new Error(
      'The host has an explicit IDE service path. Check ORCA_OPENIDEA_SERVER on that host.'
    )
  }
  const signal = AbortSignal.any([cancel, hostShutdownSignal()])
  const destination = dirname(dirname(binary))
  const parent = dirname(destination)
  await mkdir(parent, { recursive: true })
  const cwd = await mkdtemp(join(parent, '.build-'))
  try {
    const install = join(cwd, 'install')
    await (method === 'prebuilt'
      ? stageOpenIdeaPrebuild(install, signal, progress)
      : buildOpenIdeaService(install, cwd, signal, progress))
    const executable = join(
      install,
      'bin',
      process.platform === 'win32' ? 'openidea-server.exe' : 'openidea-server'
    )
    async function verify(path: string) {
      const probe = await runProcess({ program: path, args: ['--version'], cwd, signal })
      signal.throwIfAborted()
      if (probe.code !== 0 || !probe.stdout.trim().endsWith(` (protocol ${OPENIDEA_PROTOCOL})`)) {
        throw new Error('The staged IDE service did not report the expected protocol.')
      }
    }
    await verify(executable)
    // Publish the validated directory in one step. Concurrent hosts sharing a profile may have finished first.
    await rename(install, destination).catch(async (error: NodeJS.ErrnoException) => {
      if (!['EEXIST', 'ENOTEMPTY', 'EPERM'].includes(error.code ?? '')) {
        throw error
      }
      await verify(binary)
    })
    refreshOpenIdeaExecutable()
  } finally {
    await rm(cwd, { recursive: true, force: true, maxRetries: 4, retryDelay: 250 })
  }
}
