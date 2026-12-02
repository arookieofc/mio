/** Desktop main publishes managed-server actions for runtime RPC; headless hosts without a registry advertise none. */
import type {
  MiodManagedPastLiveTerminals,
  MiodManagedCancelStopResult,
  MiodManagedDeployResult,
  MiodManagedForgetResult,
  MiodManagedRecoveryResult,
  MiodManagedRollbackResult,
  MiodManagedRuntimeStatus,
  MiodManagedStopResult
} from '../../../../shared/remote-runtime/miod-lifecycle/miod-managed-runtime'

export type ManagedServerActions = {
  status: (selector: string) => Promise<MiodManagedRuntimeStatus>
  update: (
    selector: string,
    force: boolean,
    pastLiveTerminals?: MiodManagedPastLiveTerminals,
    /** With force, accepts that terminals miod runs itself end when the census cannot count them. */
    endInProcessTerminals?: boolean
  ) => Promise<MiodManagedDeployResult>
  rollback: (selector: string) => Promise<MiodManagedRollbackResult>
  /** `acceptChangedState` restores the snapshot over state a rejected build changed. */
  recover: (selector: string, acceptChangedState?: boolean) => Promise<MiodManagedRecoveryResult>
  stop: (selector: string) => Promise<MiodManagedStopResult>
  cancelStop: (selector: string) => Promise<MiodManagedCancelStopResult>
  forget: (selector: string) => Promise<MiodManagedForgetResult>
  /** Forget only while another saved entry still manages the same server. */
  forgetRedundant: (selector: string) => Promise<MiodManagedForgetResult>
}

let registered: ManagedServerActions | null = null

export function registerManagedServerActions(actions: ManagedServerActions | null): void {
  registered = actions
}

export function getManagedServerActions(): ManagedServerActions | null {
  return registered
}
