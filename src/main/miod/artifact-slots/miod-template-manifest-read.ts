// Reading and interpreting the packaged miod template manifest: which files a target needs,
// their pinned digests, and the target markers that prove the template matches this client.
import { readFile } from 'node:fs/promises'
import { dirname, join } from 'node:path'
import {
  MIOD_MOBILE_WEB_DIR,
  MIOD_MOBILE_WEB_MANIFEST,
  MIOD_NODE_RUNTIME_MARKER_FILENAME,
  MIOD_SERVER_TARGET_FILENAME,
  MIOD_TEMPLATE_MANIFEST_FILENAME,
  MIOD_TEMPLATE_TARGETS_DIR,
  compareCodeUnits,
  isMiodExecutableArtifact,
  isMiodMobileWebAssetPath,
  miodArtifactFilenames,
  miodTemplateCommonFilenames,
  miodTemplatePackagedRipgrep,
  miodTemplateTargetFilenames
} from '../../../shared/remote-runtime/miod-distribution/miod-artifacts'
import {
  pinnedNodeRuntimeAsset,
  type NodeRuntimeTarget
} from '../../../shared/node-runtime/node-runtime-pin'
import type { ArtifactSource, ExpectedSha256 } from './miod-artifact-source-verification'
import { MiodTemplateManifestSchema, type MiodTemplateManifest } from './miod-template-manifest'
import { MiodHostUnsupportedError } from '../diagnostics/miod-host-unavailable'

export function artifactSources(
  templateDir: string,
  target: NodeRuntimeTarget,
  manifest: MiodTemplateManifest,
  mobileWebAssets: readonly string[]
): ArtifactSource[] {
  const targetDir = join(templateDir, MIOD_TEMPLATE_TARGETS_DIR, target)
  const targetManifest = manifest.targets[target]
  if (!targetManifest) {
    throw new MiodHostUnsupportedError(`Packaged miod template does not support ${target}`)
  }
  const packagedRipgrep = miodTemplatePackagedRipgrep(
    manifest.schemaVersion,
    target,
    targetManifest.packagedRipgrep
  )
  const targetFiles = new Set(miodTemplateTargetFilenames(target))
  const required = miodArtifactFilenames(target, mobileWebAssets).map((filename) => ({
    filename,
    path: join(
      filename === packagedRipgrep
        ? dirname(templateDir)
        : targetFiles.has(filename)
          ? targetDir
          : templateDir,
      ...filename.split('/')
    ),
    executable: isMiodExecutableArtifact(filename)
  }))
  if (!targetManifest.browserName) {
    return required
  }
  return [
    ...required,
    {
      filename: targetManifest.browserName,
      path: join(
        targetManifest.packagedBrowser ? dirname(templateDir) : targetDir,
        targetManifest.browserName
      ),
      executable: true
    }
  ]
}

export function expectedTemplateSha256(
  target: NodeRuntimeTarget,
  manifest: MiodTemplateManifest,
  mobileWebAssets: readonly string[]
): Map<string, ExpectedSha256> {
  const targetManifest = manifest.targets[target]
  if (!targetManifest) {
    throw new MiodHostUnsupportedError(`Packaged miod template does not support ${target}`)
  }
  const expected = new Map<string, ExpectedSha256>()
  for (const filename of miodTemplateCommonFilenames(mobileWebAssets)) {
    const sha256 = manifest.commonSha256[filename]
    if (!sha256) {
      throw new Error(`Packaged miod template manifest omits ${filename}`)
    }
    expected.set(filename, { sha256, label: `miod template ${filename}` })
  }
  for (const filename of miodTemplateTargetFilenames(target)) {
    const sha256 = targetManifest.files[filename]
    if (!sha256) {
      throw new Error(`Packaged miod template manifest omits ${target} ${filename}`)
    }
    expected.set(filename, { sha256, label: `${target} ${filename}` })
  }
  if (targetManifest.browserName && targetManifest.browserSha256) {
    // Browser names must not override required-file digests.
    if (expected.has(targetManifest.browserName)) {
      throw new Error(`Packaged miod template ${target} browser name collides with a slot file`)
    }
    expected.set(targetManifest.browserName, {
      sha256: targetManifest.browserSha256,
      label: `${target} browser`
    })
  }
  return expected
}

/** Read asset names from the verified template manifest without extra WSL-wake file reads. */
export function templateMobileWebAssets(manifest: MiodTemplateManifest): string[] {
  const prefix = `${MIOD_MOBILE_WEB_DIR}/`
  const assets = Object.keys(manifest.commonSha256).filter(
    (filename) => filename.startsWith(prefix) && filename !== MIOD_MOBILE_WEB_MANIFEST
  )
  // Asset names become slot copy destinations; reject paths that escape.
  const unsafe = assets.find((filename) => !isMiodMobileWebAssetPath(filename.slice(prefix.length)))
  if (unsafe) {
    throw new Error(`Packaged miod template names an unsafe page asset: ${unsafe}`)
  }
  return assets.sort(compareCodeUnits)
}

export async function readTemplateManifest(templateDir: string): Promise<MiodTemplateManifest> {
  return MiodTemplateManifestSchema.parse(
    JSON.parse(await readFile(join(templateDir, MIOD_TEMPLATE_MANIFEST_FILENAME), 'utf8'))
  )
}

export async function verifyTemplateMarkers(
  templateDir: string,
  target: NodeRuntimeTarget
): Promise<void> {
  const targetDir = join(templateDir, MIOD_TEMPLATE_TARGETS_DIR, target)
  if ((await readFile(join(targetDir, MIOD_SERVER_TARGET_FILENAME), 'utf8')).trim() !== target) {
    throw new Error(`Packaged miod template target identity does not match ${target}`)
  }
  // Match this client’s runtime pin: it is the runtime the client will upload.
  const runtimeReference = await readFile(
    join(targetDir, MIOD_NODE_RUNTIME_MARKER_FILENAME),
    'utf8'
  )
  if (runtimeReference.trim() !== pinnedNodeRuntimeAsset(target).executableSha256) {
    throw new Error(`Packaged miod template ${target} does not reference the pinned Node`)
  }
}
