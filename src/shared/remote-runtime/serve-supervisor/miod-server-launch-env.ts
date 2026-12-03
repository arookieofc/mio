import { MIOD_IDLE_TIMEOUT_ENV } from '../miod-lifecycle/miod-idle-exit'
import { MIOD_MANAGED_ACTIVATION_ROOT_ENV } from './miod-managed-launch-env'

/** WSL-host launch marker; SSH guests and WSLg retain their original PATH. */
export const MIOD_WSL_HOST_ENV = 'MIO_WSL_MIOD_HOST'

/** Desktop-provided registry ID; guests cannot read it themselves. */
export const MIOD_WSL_DISTRO_GUID_ENV = 'MIO_WSL_DISTRO_GUID'

/** The AppImage file `mio serve` runs from: miod's slot has no Electron, so its browser helper launches this. */
export const MIO_SERVE_APPIMAGE_ENV = 'MIO_SERVE_APPIMAGE'

/**
 * What a client puts in a server's launch env. A user's own `miod` started from one of the
 * server's shells is not that server, so every pane scrubs these.
 */
export const MIOD_SERVER_LAUNCH_ENV_KEYS = [
  // Not client-managed.
  MIOD_MANAGED_ACTIVATION_ROOT_ENV,
  // Keeps the default idle window.
  MIOD_IDLE_TIMEOUT_ENV,
  // Not a WSL host: no migration capabilities, no /mnt/c refusal, no account-push wait.
  MIOD_WSL_HOST_ENV,
  MIOD_WSL_DISTRO_GUID_ENV,
  // A user's own miod must look up its own installed app.
  MIO_SERVE_APPIMAGE_ENV
] as const
