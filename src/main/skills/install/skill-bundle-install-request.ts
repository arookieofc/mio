import {
  type SkillBundleInstallProgress,
  SkillBundleInstallRequestSchema,
  type SkillBundleInstallRequest,
  type SkillBundleInstallResult,
  type SkillBundlePackageIdentity
} from '../../../shared/skills/installation/skill-bundle-install-contract'
import { resolveSkillInstallDestination } from './skill-install-destinations'
import { installSkillBundle } from './skill-bundle-installation'
import { skillInstallTargetOptions } from './skill-install-target-options'
import { startSkillBundleInstallOperation } from '../observability/skill-operation-observability'
import {
  resolveSkillInstallIngress,
  type SkillInstallRequestDependencies,
  type StagedSkillPackage
} from './skill-install-ingress'

export type SkillBundleInstallRequestDependencies =
  SkillInstallRequestDependencies<SkillBundlePackageIdentity> & {
    onProgress?: (progress: SkillBundleInstallProgress) => void
  }

async function executeParsedSkillBundleInstallRequest(
  request: SkillBundleInstallRequest,
  dependencies: SkillBundleInstallRequestDependencies
): Promise<SkillBundleInstallResult> {
  let ingress: StagedSkillPackage | null = null
  try {
    const destination = await resolveSkillInstallDestination(
      request.destination,
      dependencies.authority
    )
    ingress = await resolveSkillInstallIngress(
      request,
      dependencies,
      'skill-bundle-staged-upload-unsupported'
    )
    const target = await skillInstallTargetOptions(destination, request.providers, dependencies)
    return await installSkillBundle({
      ...target,
      operationId: request.operationId,
      archivePath: ingress.archivePath,
      packageId: request.package.packageId,
      versionId: request.package.versionId,
      bundleDigest: request.package.bundleDigest,
      selectedSkillIds: request.selectedSkillIds,
      conflictDecisions: new Map(
        request.conflictDecisions.map((decision) => [decision.skillId, decision.resolution])
      ),
      expectedArchiveSha256: request.package.archiveSha256,
      onProgress: dependencies.onProgress
    })
  } finally {
    await ingress?.cleanup()
  }
}

export async function executeSkillBundleInstallRequest(
  input: unknown,
  dependencies: SkillBundleInstallRequestDependencies
): Promise<SkillBundleInstallResult> {
  const request = SkillBundleInstallRequestSchema.parse(input)
  const operation = startSkillBundleInstallOperation(request)
  try {
    const result = await executeParsedSkillBundleInstallRequest(request, dependencies)
    operation.complete(result)
    return result
  } catch (error) {
    operation.fail(error)
    throw error
  }
}
