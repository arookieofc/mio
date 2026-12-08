import {
  SkillInstallRequestSchema,
  type SkillInstallRequest,
  type SkillInstallResult
} from '../../../shared/skills/installation/skill-install-contract'
import { resolveSkillInstallDestination } from './skill-install-destinations'
import { installSharedSkill } from './skill-installation'
import { skillInstallTargetOptions } from './skill-install-target-options'
import { skillInstallFailureFromError } from './skill-install-operation-error'
import { startSkillInstallOperation } from '../observability/skill-operation-observability'
import {
  resolveSkillInstallIngress,
  type SkillInstallRequestDependencies,
  type StagedSkillPackage
} from './skill-install-ingress'

export type { SkillInstallRequestDependencies } from './skill-install-ingress'

export async function executeSkillInstallRequest(
  input: unknown,
  dependencies: SkillInstallRequestDependencies
): Promise<SkillInstallResult> {
  const request = SkillInstallRequestSchema.parse(input)
  const operation = startSkillInstallOperation(request)
  try {
    const result = await executeParsedSkillInstallRequest(request, dependencies)
    operation.complete(result)
    return result
  } catch (error) {
    operation.fail(error)
    throw error
  }
}

async function executeParsedSkillInstallRequest(
  request: SkillInstallRequest,
  dependencies: SkillInstallRequestDependencies
): Promise<SkillInstallResult> {
  const destination = await resolveSkillInstallDestination(
    request.destination,
    dependencies.authority
  )
  let ingress: StagedSkillPackage | null = null
  try {
    ingress = await resolveSkillInstallIngress(
      request,
      dependencies,
      'skill-install-staged-upload-unsupported'
    )
    const target = await skillInstallTargetOptions(destination, request.providers, dependencies)
    return await installSharedSkill({
      ...target,
      operationId: request.operationId,
      archivePath: ingress.archivePath,
      expectedArchiveSha256: request.package.archiveSha256,
      expectedPackageDigest: request.package.packageDigest,
      expectedPackageId: request.package.packageId,
      expectedVersionId: request.package.versionId,
      conflictResolution: request.conflictResolution
    })
  } catch (error) {
    const failure = skillInstallFailureFromError(error)
    if (failure?.category !== 'cancelled') {
      throw error
    }
    return {
      operationId: request.operationId,
      status: 'cancelled',
      name: request.package.packageId,
      packageDigest: request.package.packageDigest,
      placements: [],
      errmiotegory: failure.code,
      failure
    }
  } finally {
    await ingress?.cleanup()
  }
}
