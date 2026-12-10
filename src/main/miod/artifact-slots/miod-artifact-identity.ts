import { createHash } from 'node:crypto'
import { createReadStream } from 'node:fs'
import { access, readFile } from 'node:fs/promises'
import { join } from 'node:path'
import { z } from 'zod'
import {
  MIOD_MOBILE_WEB_MANIFEST,
  MIOD_SERVER_TARGET_FILENAME,
  MIOD_VERSION,
  miodArtifactFilenames,
  miodMobileWebAssetFilenames
} from '../../../shared/remote-runtime/miod-distribution/miod-artifacts'
import {
  COMPAT_SERVER_TARGETS,
  SERVER_TARGETS
} from '../../../shared/node-runtime/node-runtime-pin'
import { miodAgentBrowserNativeName } from '../../../shared/remote-runtime/miod-distribution/miod-agent-browser-name'

/** Hash installed bytes in the build's order; a version marker is not proof of delivery. */
export async function readMiodArtifactIdentity(directory: string): Promise<string> {
  const hash = createHash('sha256')
  for (const filename of await listMiodArtifactFilenames(directory)) {
    for await (const chunk of createReadStream(join(directory, filename))) {
      hash.update(chunk)
    }
  }
  return `${MIOD_VERSION}+${hash.digest('hex').slice(0, 12)}`
}

/** The installed files the artifact identity covers, in the build's order. */
export async function listMiodArtifactFilenames(directory: string): Promise<string[]> {
  const target = z
    .enum([...SERVER_TARGETS, ...COMPAT_SERVER_TARGETS])
    .parse((await readFile(join(directory, MIOD_SERVER_TARGET_FILENAME), 'utf8')).trim())
  const platform = target.startsWith('win32-')
    ? 'win32'
    : target.startsWith('darwin-')
      ? 'darwin'
      : 'linux'
  const browser = miodAgentBrowserNativeName(
    platform,
    target.split('-')[1] ?? '',
    target.endsWith('-musl') ? 'musl' : 'glibc'
  )
  const filenames = miodArtifactFilenames(
    target,
    miodMobileWebAssetFilenames(await readFile(join(directory, MIOD_MOBILE_WEB_MANIFEST), 'utf8'))
  )
  if (
    await access(join(directory, browser)).then(
      () => true,
      () => false
    )
  ) {
    filenames.push(browser)
  }
  return filenames
}
