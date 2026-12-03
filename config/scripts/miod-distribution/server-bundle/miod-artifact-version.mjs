import { createHash } from 'node:crypto'
import { existsSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import {
  MIOD_VERSION,
  miodArtifactFilenames
} from '../../../../src/shared/remote-runtime/miod-distribution/miod-artifacts.ts'
import { readMiodMobileWebAssetFilenames } from './miod-mobile-web-bundle.mjs'

/** The runtime enters through `.runtime-node`'s executableSha256 string, never its bytes (design D2). */
export function computeMiodFullVersion(artifactDir, { target, agentBrowserFilename }) {
  const hash = createHash('sha256')
  for (const filename of miodArtifactFilenames(
    target,
    readMiodMobileWebAssetFilenames(artifactDir)
  )) {
    const artifactPath = join(artifactDir, filename)
    if (!existsSync(artifactPath)) {
      throw new Error(
        `miod declares ${filename} in MIOD_ARTIFACTS but never emitted it. Add the build ` +
          'step, or drop it from src/shared/remote-runtime/miod-distribution/miod-artifacts.ts.'
      )
    }
    hash.update(readFileSync(artifactPath))
  }
  if (agentBrowserFilename && existsSync(join(artifactDir, agentBrowserFilename))) {
    hash.update(readFileSync(join(artifactDir, agentBrowserFilename)))
  }
  return `${MIOD_VERSION}+${hash.digest('hex').slice(0, 12)}`
}
