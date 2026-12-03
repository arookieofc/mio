import { stripCredentialsFromMessage } from '../../git/remotes/git-remote-error'
import type { MioVmRecipe } from '../../workspace-setup/mio-yaml-hook-types'

export function getProvisionedRootRecipeRepoUrl(
  checkoutMode: MioVmRecipe['checkoutMode'],
  remoteUrl: string | undefined
): string | undefined {
  if (checkoutMode !== 'provisioned-root' || !remoteUrl) {
    return undefined
  }
  return stripCredentialsFromMessage(remoteUrl)
}
