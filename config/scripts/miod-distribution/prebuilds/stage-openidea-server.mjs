import { createHash } from 'node:crypto'
import { createReadStream } from 'node:fs'
import {
  chmod,
  copyFile,
  mkdir,
  mkdtemp,
  readFile,
  readdir,
  rename,
  rm,
  stat
} from 'node:fs/promises'
import { basename, dirname, join, resolve } from 'node:path'
import { isDirectInvocation } from '../../tool-invocation/script-entry-detection.mjs'
import { runProcessSync } from '@mio/process-host'
import {
  OPENIDEA_PROTOCOL,
  OPENIDEA_REVISION,
  openIdeaServerArtifact,
  openIdeaCargoInstallArgs
} from '../../../../src/shared/editor/openidea-distribution.ts'
import { currentTarget } from './server-build-target.mjs'

const root = resolve(import.meta.dirname, '../../../..')
const rustTargets = {
  'win32-x64': 'x86_64-pc-windows-msvc',
  'win32-arm64': 'aarch64-pc-windows-msvc',
  'darwin-x64': 'x86_64-apple-darwin',
  'darwin-arm64': 'aarch64-apple-darwin',
  'linux-x64-glibc': 'x86_64-unknown-linux-gnu',
  'linux-arm64-glibc': 'aarch64-unknown-linux-gnu',
  'linux-x64-musl': 'x86_64-unknown-linux-musl',
  'linux-arm64-musl': 'aarch64-unknown-linux-musl'
}

export async function openIdeaFileSha256(path) {
  const hash = createHash('sha256')
  for await (const chunk of createReadStream(path)) {
    hash.update(chunk)
  }
  return hash.digest('hex')
}

async function stageFile(source, destination, executable) {
  const exists = await stat(destination).catch((error) => {
    if (error.code === 'ENOENT') {
      return null
    }
    throw error
  })
  if (
    exists?.size === (await stat(source)).size &&
    (!executable || (exists.mode & 0o111) === 0o111) &&
    (await openIdeaFileSha256(source)) === (await openIdeaFileSha256(destination))
  ) {
    return
  }
  await mkdir(dirname(destination), { recursive: true })
  const staging = await mkdtemp(join(dirname(destination), '.stage-'))
  try {
    const file = join(staging, basename(destination))
    await copyFile(source, file)
    if (executable) {
      await chmod(file, 0o755)
    }
    await rename(file, destination)
  } finally {
    await rm(staging, { recursive: true, force: true })
  }
}

export function openIdeaBuildInstall(target) {
  const triple = rustTargets[target]
  if (!triple) {
    throw new Error(`Unknown OpenIDEA server target: ${target}`)
  }
  return join(root, '.cache', 'openidea-build', OPENIDEA_REVISION, triple)
}

async function ensureInstalled(target, filename, linuxRelease) {
  const cache = join(root, '.cache', 'openidea-build')
  const triple = rustTargets[target]
  const install = linuxRelease
    ? join(openIdeaBuildInstall(target), 'glibc-2.31')
    : openIdeaBuildInstall(target)
  const binary = join(install, 'bin', filename)
  if ((await stat(binary, { throwIfNoEntry: false }))?.isFile()) {
    return binary
  }
  const targetDir = join(process.env.CARGO_TARGET_DIR ?? join(cache, 'target'), OPENIDEA_REVISION)
  let args = openIdeaCargoInstallArgs(install, triple)
  let program = process.env.CARGO || 'cargo'
  if (linuxRelease) {
    await mkdir(install, { recursive: true })
    program = 'docker'
    // Bullseye moved to the archive. The build still targets glibc 2.31.
    const aptSources = [
      'deb https://archive.debian.org/debian bullseye main',
      'deb https://archive.debian.org/debian-security bullseye-security main'
    ]
    const installDependencies = [
      `printf '%s\\n' ${aptSources.map((source) => `'${source}'`).join(' ')} > /etc/apt/sources.list`,
      'apt-get update -qq',
      'apt-get install -y --no-install-recommends cmake clang libclang-dev',
      'exec cargo "$@"'
    ].join(' && ')
    args = [
      'run',
      '--rm',
      '-v',
      `${install}:/install`,
      'rust:1.96-bullseye@sha256:21d112adb6ab370d39eef8f861f10b42342419b9569e7a05dac15e19eb65a3b4',
      'sh',
      '-ec',
      installDependencies,
      'cargo',
      ...openIdeaCargoInstallArgs('/install', triple)
    ]
  }
  const result = runProcessSync({
    program,
    args,
    cwd: root,
    env: {
      ...process.env,
      // Cargo can reuse same-version workspace crates from an older git checkout.
      CARGO_TARGET_DIR: targetDir,
      CARGO_BUILD_BUILD_DIR: process.env.CARGO_BUILD_BUILD_DIR
        ? join(process.env.CARGO_BUILD_BUILD_DIR, OPENIDEA_REVISION)
        : targetDir
    },
    stdio: 'inherit',
    timeoutMs: null
  })
  if (result.code !== 0) {
    throw new Error(`Building OpenIDEA for ${triple} failed (exit ${result.code}).`)
  }
  return binary
}

export async function stageOpenIdeaServer(slotRoot, target, { linuxRelease = false } = {}) {
  const triple = rustTargets[target]
  if (!triple) {
    throw new Error(`Unknown OpenIDEA server target: ${target}`)
  }
  const windows = target.startsWith('win32-')
  const destination = join(slotRoot, openIdeaServerArtifact(windows))
  const source = await ensureInstalled(target, basename(destination), linuxRelease)
  if (target === currentTarget()) {
    const probe = runProcessSync({ program: source, args: ['--version'] })
    if (probe.code !== 0 || !probe.stdout.trim().endsWith(` (protocol ${OPENIDEA_PROTOCOL})`)) {
      throw new Error(
        `Expected an OpenIDEA protocol ${OPENIDEA_PROTOCOL} executable for ${target}.`
      )
    }
  }
  const notices = join(root, 'resources', 'licenses', 'openidea')
  const licenses = join(dirname(dirname(destination)), 'licenses')
  for (const name of await readdir(notices, { recursive: true })) {
    const notice = join(notices, name)
    if ((await stat(notice)).isFile()) {
      await stageFile(notice, join(licenses, name), false)
    }
  }
  await stageFile(source, destination, !windows)
  console.log(`[openidea] ${target} ${OPENIDEA_REVISION.slice(0, 10)} -> ${destination}`)
  return destination
}

if (isDirectInvocation(import.meta.url, process.argv[1])) {
  const slot = resolve(process.argv[2] ?? join(root, 'out', 'miod'))
  const target = (await readFile(join(slot, '.server-target'), 'utf8')).trim()
  await stageOpenIdeaServer(slot, target)
}
