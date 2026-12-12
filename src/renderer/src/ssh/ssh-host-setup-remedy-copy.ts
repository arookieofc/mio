// Mirror main's SETUP_REMEDY_MESSAGES through the catalog.
import { translate } from '@/i18n/i18n'
import type { Translate } from '@/i18n/use-translate'
import type { SshHostServerStatusLine } from './ssh-host-server-status-copy'
import {
  sshHostServerSetupRemedy,
  type SshHostServerSetupRemedy
} from '../../../shared/remote-runtime/ssh/ssh-host-server-setup-remedy'

export function sshHostSetupRemedyText(
  remedy: SshHostServerSetupRemedy,
  t: Translate = translate
): string {
  switch (remedy) {
    case 'retry':
      return t(
        'auto.components.settings.sshHostServer.setupRetry',
        'Mio couldn’t start its server on this host. Try connecting again.'
      )
    case 'free-host-space':
      return t(
        'auto.components.settings.sshHostServer.setupFreeHostSpace',
        'This host doesn’t have enough free disk space for Mio to keep a backup of its server data while starting it. Free up space on the host, then connect again.'
      )
    case 'stop-unmanaged-runtime':
      return t(
        'auto.components.settings.sshHostServer.setupStopUnmanagedRuntime',
        'A Mio server this app didn’t start still appears to be using this host’s Mio data. Stop it on the host, then connect again. This host’s Details, in Settings > SSH Hosts, names its process.'
      )
    case 'see-details':
      return t(
        'auto.components.settings.sshHostServer.setupSeeDetails',
        'Mio couldn’t start its server on this host. The cause is in this host’s Details, in Settings > SSH Hosts.'
      )
  }
}

export function setupStoppedLine(
  code: string | undefined,
  t: Translate = translate
): SshHostServerStatusLine {
  if (code === 'ssh_install_busy') {
    return {
      tone: 'warning',
      text: t(
        'auto.components.settings.sshHostServer.installBusy',
        'Another install holds the lock. Try again later.'
      )
    }
  }
  if (code === 'ssh_upload_stalled' || code === 'ssh_setup_timeout') {
    return {
      tone: 'warning',
      text:
        code === 'ssh_upload_stalled'
          ? t(
              'auto.components.settings.sshHostServer.uploadStalled',
              'Upload stalled. Connect again to retry.'
            )
          : t(
              'auto.components.settings.sshHostServer.setupTimeout',
              'Setup timed out. Connect again to retry.'
            )
    }
  }
  const remedy = sshHostServerSetupRemedy(code)
  return {
    // Only a host-side fix the user must make reads as an error.
    tone: remedy === 'retry' || remedy === 'see-details' ? 'warning' : 'destructive',
    text: sshHostSetupRemedyText(remedy, t)
  }
}
