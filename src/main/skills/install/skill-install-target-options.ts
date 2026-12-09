import type { SkillInstallRequest } from '../../../shared/skills/installation/skill-install-contract'
import { selectedOrDetectedSkillProviders } from '../../../shared/skills/installation/skill-install-providers'
import { createWslSkillInstallFilesystem } from '../filesystem/skill-wsl-install-filesystem'
import { detectSkillProvidersInWsl } from '../providers/skill-wsl-provider-detection'
import type { ResolvedSkillInstallDestination } from './skill-install-destinations'
import type { SkillInstallRequestDependencies } from './skill-install-ingress'

export async function skillInstallTargetOptions(
  destination: ResolvedSkillInstallDestination,
  providers: SkillInstallRequest['providers'],
  dependencies: Pick<
    SkillInstallRequestDependencies,
    'authority' | 'stateDirectory' | 'signal' | 'detectProviders' | 'resolveProviderRootOverrides'
  >
) {
  const { wslDistro, scope, homeDirectory, workspaceDirectory, destinationIdentity } = destination
  const detectedProviders = selectedOrDetectedSkillProviders(
    wslDistro ? await detectSkillProvidersInWsl(wslDistro) : await dependencies.detectProviders(),
    providers
  )
  const providerRootOverrides = await dependencies.resolveProviderRootOverrides?.(destination)
  const filesystem = wslDistro
    ? createWslSkillInstallFilesystem({
        distro: wslDistro,
        homeDirectory,
        workspaceDirectory,
        providerRootOverrides
      })
    : undefined
  return {
    scope,
    homeDirectory,
    workspaceDirectory,
    mioStateDirectory: dependencies.stateDirectory,
    detectedProviders,
    providerRootOverrides,
    destinationIdentity,
    hostIdentity: dependencies.authority.environmentId,
    filesystem,
    wslDistro,
    signal: dependencies.signal
  }
}
