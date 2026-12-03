import type { MiodManagedRefusal } from './miod-managed-runtime'
import type { MiodDaemonRetirementVerdict } from './miod-stop-request'

export type MiodDecommissionResult =
  | {
      outcome: 'decommissioned'
      version: string
      /** The daemon's fate: `retired`, or kept with its terminals (`live`/`unverifiable`). */
      retirement: MiodDaemonRetirementVerdict
    }
  | MiodManagedRefusal
