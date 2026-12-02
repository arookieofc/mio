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
import { runProcessSync } from '@orca/process-host'
import {
  OPENIDEA_PROTOCOL,
  OPENIDEA_REVISION,
  openIdeaServerArtifact
} from '../../../../src/shared/editor/openidea-distribution.ts'
import { currentTarget } from './server-build-target.mjs'

const root = resolve(import.meta.dirname, '../../../..')
const repository = 'https://github.com/arookieofc/openidea.git'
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

async function sha256(path) {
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
    (await sha256(source)) === (await sha256(destination))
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

async function ensureInstalled(triple, filename) {
  const cache = join(root, '.cache', 'openidea-build')
  const install = join(cache, OPENIDEA_REVISION, triple)
  const binary = join(install, 'bin', filename)
  if ((await stat(binary, { throwIfNoEntry: false }))?.isFile()) {
    return binary
  }
  const targetDir = join(process.env.CARGO_TARGET_DIR ?? join(cache, 'target'), OPENIDEA_REVISION)
  const result = runProcessSync({
    program: process.env.CARGO || 'cargo',
    args: [
      'install',
      '--locked',
      '--git',
      repository,
      '--rev',
      OPENIDEA_REVISION,
      '--target',
      triple,
      '--bin',
      'openidea-server',
      '--root',
      install,
      'ide-host'
    ],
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

export async function stageOpenIdeaServer(slotRoot, target) {
  const triple = rustTargets[target]
  if (!triple) {
    throw new Error(`Unknown OpenIDEA server target: ${target}`)
  }
  const windows = target.startsWith('win32-')
  const destination = join(slotRoot, openIdeaServerArtifact(windows))
  const source = await ensureInstalled(triple, basename(destination))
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
  const slot = resolve(process.argv[2] ?? join(root, 'out', 'orcad'))
  const target = (await readFile(join(slot, '.server-target'), 'utf8')).trim()
  await stageOpenIdeaServer(slot, target)
}
