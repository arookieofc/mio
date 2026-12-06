import { copyFile, mkdir, stat } from 'node:fs/promises'
import { dirname, isAbsolute, join } from 'node:path'
import { openIdeaPrebuildName } from '../../../shared/editor/openidea-distribution'
import { readNodeFileWithinLimit } from '../../../shared/file-content/node-bounded-file-reader'
import { SERVER_TARGETS } from '../../../shared/node-runtime/node-runtime-pin'
import { getMainHttpClient } from '../../network/http-client'
import { verifyFileSha256 } from '../../node-runtime/pinned-runtime-materializer'
import {
  downloadVerifiedArchive,
  extractRuntimeArchive
} from '../../node-runtime/runtime-archive-download'
import {
  detectNativeHostAbi,
  isBelowGlibcFloor,
  nativeSlotName
} from '../../miod/native-runtime/native-host-abi'
import releaseIndex from './openidea-release-assets.json'

const release: { version: string; tag?: string; assets: Record<string, string> } = releaseIndex
const maxArchiveBytes = 256 * 1024 * 1024
let host: ReturnType<typeof detectNativeHostAbi> | undefined

function hostArchive() {
  host ??= detectNativeHostAbi()
  const target = nativeSlotName(host)
  if (
    !SERVER_TARGETS.some((known) => known === target) ||
    (host.libc === 'glibc' && isBelowGlibcFloor(host.glibcVersion) !== false)
  ) {
    return undefined
  }
  return openIdeaPrebuildName(target)
}

export function openIdeaPrebuildSource(): 'local' | 'release' | undefined {
  const name = hostArchive()
  if (!name) {
    return undefined
  }
  if (process.env.MIO_OPENIDEA_PREBUILDS) {
    return 'local'
  }
  return release.assets[name] ? 'release' : undefined
}

export async function stageOpenIdeaPrebuild(
  install: string,
  signal: AbortSignal,
  progress: (line: string) => void
) {
  const name = hostArchive()
  const source = openIdeaPrebuildSource()
  if (!name || !source) {
    throw new Error('This host has no matching prebuilt IDE service.')
  }
  const archive = join(dirname(install), name)
  const label = 'OpenIDEA'
  if (source === 'local') {
    const root = process.env.MIO_OPENIDEA_PREBUILDS
    if (!root || !isAbsolute(root)) {
      throw new Error('MIO_OPENIDEA_PREBUILDS must be an absolute directory on the host.')
    }
    const file = join(root, name)
    const { buffer } = await readNodeFileWithinLimit(`${file}.sha256`, 128, {
      regularFileOnly: true,
      signal
    })
    const digest = buffer.toString('utf8').trim()
    if (!/^[a-f0-9]{64}$/.test(digest)) {
      throw new Error('Invalid IDE service package checksum.')
    }
    const info = await stat(file)
    if (!info.isFile() || info.size > maxArchiveBytes) {
      throw new Error('Invalid IDE service archive.')
    }
    progress(`Verifying ${name}`)
    await copyFile(file, archive)
    await verifyFileSha256(archive, digest, label, signal)
  } else {
    const tag = release.tag ?? `v${release.version}`
    const url = `https://github.com/arookieofc/mio/releases/download/${tag}/${name}`
    await downloadVerifiedArchive(
      { label, url, archiveSha256: release.assets[name], maxArchiveBytes },
      archive,
      getMainHttpClient().fetch,
      signal,
      undefined,
      (bytes) => progress(`Downloading OpenIDEA · ${Math.floor(bytes / (1024 * 1024))} MiB`),
      30_000
    )
  }
  signal.throwIfAborted()
  progress(`Unpacking ${name}`)
  await mkdir(install)
  const result = await extractRuntimeArchive({ label }, archive, install, signal)
  signal.throwIfAborted()
  if (result.code !== 0) {
    throw new Error(result.stderr.trim() || 'Could not unpack the verified IDE service archive.')
  }
}
