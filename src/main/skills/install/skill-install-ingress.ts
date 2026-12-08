import { isAbsolute, join } from 'node:path'
import type { SkillInstallRequest } from '../../../shared/skills/installation/skill-install-contract'
import { downloadSkillPackageGrant } from '../package-download/skill-package-download'
import type { SkillProviderRootOverrides } from '../providers/skill-provider-destinations'
import type { SkillInstallDestinationAuthority } from './skill-install-destinations'

export type StagedSkillPackage = {
  archivePath: string
  cleanup(): Promise<void>
}

export type SkillInstallRequestDependencies<Identity = SkillInstallRequest['package']> = {
  authority: SkillInstallDestinationAuthority
  stateDirectory: string
  allowedDownloadOrigins: readonly string[]
  requireHttps: boolean
  allowTrustedLocalFile?: boolean
  signal?: AbortSignal
  fetcher?: typeof fetch
  detectProviders: () => Promise<readonly string[]>
  resolveProviderRootOverrides?: (destination: {
    scope: 'global' | 'workspace'
    homeDirectory: string
    workspaceDirectory?: string
    wslDistro?: string
  }) => Promise<SkillProviderRootOverrides> | SkillProviderRootOverrides
  resolveStagedUpload?: (uploadId: string, identity: Identity) => Promise<StagedSkillPackage>
}

export async function resolveSkillInstallIngress<
  Identity extends Pick<SkillInstallRequest['package'], 'archiveSha256' | 'compressedBytes'>
>(
  request: { ingress: SkillInstallRequest['ingress']; package: Identity },
  dependencies: SkillInstallRequestDependencies<Identity>,
  unsupportedUploadError: string
): Promise<StagedSkillPackage> {
  if (request.ingress.kind === 'download-grant') {
    return downloadSkillPackageGrant({
      url: request.ingress.url,
      expiresAt: request.ingress.expiresAt,
      expectedArchiveSha256: request.package.archiveSha256,
      expectedCompressedBytes: request.package.compressedBytes,
      temporaryRoot: join(dependencies.stateDirectory, 'skill-installs', 'downloads'),
      allowedOrigins: dependencies.allowedDownloadOrigins,
      requireHttps: dependencies.requireHttps,
      signal: dependencies.signal,
      fetcher: dependencies.fetcher
    })
  }
  if (request.ingress.kind === 'staged-upload') {
    if (!dependencies.resolveStagedUpload) {
      throw new Error(unsupportedUploadError)
    }
    return dependencies.resolveStagedUpload(request.ingress.uploadId, request.package)
  }
  if (!dependencies.allowTrustedLocalFile || !isAbsolute(request.ingress.path)) {
    throw new Error('skill-install-local-ingress-rejected')
  }
  return { archivePath: request.ingress.path, cleanup: async () => undefined }
}
