import { useEffect } from 'react'
import {
  getCachedMagpieAvailability,
  useIsMagpieAvailable
} from '@/runtime/magpie/magpie-availability'
import type { RuntimeClientTarget } from '../../../../../shared/remote-runtime/host-catalog/runtime-client-target'
import type { SettingsNavigationTarget } from '../navigation/settings-navigation-types'
import type { SettingsInteractionController } from '../page/use-settings-interaction-controller'
import type { SettingsStoreModel } from '../page/use-settings-store-model'
import { MAGPIE_ACCOUNTS_SECTION_ID } from './magpie-search'

/** Redirects legacy `pane: 'accounts'` links to `Magpie Gateway -> Subscription accounts` when Magpie is active. */
export function resolveMagpieAccountsNavigationTarget(
  target: SettingsNavigationTarget,
  fallbackHost: RuntimeClientTarget
): SettingsNavigationTarget {
  if (target.pane !== 'accounts') {
    return target
  }
  const effectiveHost = target.hostScope ?? fallbackHost
  if (!getCachedMagpieAvailability(effectiveHost)) {
    return target
  }
  return {
    ...target,
    pane: 'magpie',
    sectionId: MAGPIE_ACCOUNTS_SECTION_ID
  }
}

export function useMagpieAccountsActiveSectionRedirect(
  model: SettingsStoreModel,
  interactions: SettingsInteractionController
): void {
  const { activeSectionId, setActiveSectionId, setMountedSectionIds, setPendingNavRequestTick } =
    model
  const { pendingNavSectionRef, pendingScrollTargetRef } = interactions
  const magpieAvailable = useIsMagpieAvailable(model.settingsHostScope.target)

  useEffect(() => {
    if (!magpieAvailable || activeSectionId !== 'accounts') {
      return
    }
    setActiveSectionId('magpie')
    setMountedSectionIds((previous) => {
      if (previous.has('magpie')) {
        return previous
      }
      return new Set(previous).add('magpie')
    })
    pendingNavSectionRef.current = 'magpie'
    pendingScrollTargetRef.current = MAGPIE_ACCOUNTS_SECTION_ID
    setPendingNavRequestTick((tick) => tick + 1)
  }, [
    activeSectionId,
    magpieAvailable,
    pendingNavSectionRef,
    pendingScrollTargetRef,
    setActiveSectionId,
    setMountedSectionIds,
    setPendingNavRequestTick
  ])
}
