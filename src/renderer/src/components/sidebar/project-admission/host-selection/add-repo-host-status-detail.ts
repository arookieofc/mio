import {
  type SidebarHostOption,
  getSidebarHostHealthLabel
} from '../../worktree-list/controls/sidebar-host-options'
import { translateExecutionHostDetail } from '../../../../runtime/hosts/display/execution-host-label'
import { describeRuntimeCompatBlock } from '@/runtime/hosts/display/runtime-host-copy'
import type { Translate } from '@/i18n/use-translate'
import { translate } from '@/i18n/i18n'
import { formatBytes } from '../../../../../../shared/text/format-bytes'

export function getAddRepoHostStatusDetail(
  host: SidebarHostOption,
  t: Translate = translate
): string {
  if (host.sshSetup) {
    const { phase, uploadedBytes } = host.sshSetup
    if (uploadedBytes !== undefined) {
      return t('auto.components.sidebar.AddRepoHostSelector.uploaded', 'Uploaded {{size}}', {
        size: formatBytes(uploadedBytes)
      })
    }
    if (phase === 'deploying') {
      return t('auto.components.sidebar.AddRepoHostSelector.installing', 'Installing Mio Server…')
    }
    if (phase === 'starting') {
      return t('auto.components.sidebar.AddRepoHostSelector.starting', 'Starting Mio Server…')
    }
    if (phase === 'connecting') {
      return t('auto.components.sidebar.AddRepoHostSelector.pairing', 'Connecting to Mio Server…')
    }
    return host.detail
  }
  // A disabled WSL feature is not a disconnected-host failure.
  if (host.wslUnavailable) {
    return translateExecutionHostDetail(host.detail)
  }
  if (host.compatibility?.kind === 'blocked') {
    return describeRuntimeCompatBlock(host.compatibility, t)
  }
  const detail = host.failureReason ?? translateExecutionHostDetail(host.detail)
  return `${getSidebarHostHealthLabel(host.health, host.blockedReason, t, host.vmState)}${detail ? ` - ${detail}` : ''}`
}
