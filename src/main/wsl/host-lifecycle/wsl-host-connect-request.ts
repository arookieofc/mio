import type {
  WslHostConnectIntent,
  WslHostPastUncountedTerminals
} from '../../../shared/remote-runtime/wsl-hosts/wsl-host-types'

export type WslHostConnectRequest = {
  intent?: WslHostConnectIntent
  /** Update anyway over an uncounted census, pinned to the build the user confirmed. */
  pastUncountedTerminals?: WslHostPastUncountedTerminals
  withdrawPendingRemoval?: boolean
}
