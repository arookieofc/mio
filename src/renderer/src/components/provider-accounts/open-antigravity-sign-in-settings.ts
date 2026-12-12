import { MAGPIE_ACCOUNTS_SECTION_ID } from '@/components/settings/magpie/magpie-search'
import { getCachedMagpieAvailability } from '@/runtime/magpie/magpie-availability'
import { useAppStore } from '@/store'
import type { RuntimeClientTarget } from '../../../../shared/remote-runtime/host-catalog/runtime-client-target'

/** Opens Settings › Magpie › Subscription accounts (when active) or legacy AI Provider Accounts › Antigravity. */
export function openAntigravitySignInSettings(host: RuntimeClientTarget | undefined): void {
  const { openSettingsTarget, openSettingsPage } = useAppStore.getState()
  if (getCachedMagpieAvailability(host ?? { kind: 'local' })) {
    openSettingsTarget({
      pane: 'magpie',
      repoId: null,
      sectionId: MAGPIE_ACCOUNTS_SECTION_ID,
      ...(host ? { hostScope: host } : {})
    })
    openSettingsPage()
    return
  }
  openSettingsTarget({
    pane: 'accounts',
    repoId: null,
    sectionId: 'accounts-antigravity',
    ...(host ? { hostScope: host, intent: 'native-accounts' as const } : {})
  })
  openSettingsPage()
}
