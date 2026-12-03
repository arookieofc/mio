import type {
  MioUninstallFinishAction,
  MioUninstallPlan,
  MioUninstallRunStepArgs
} from '../../../uninstall/mio-uninstall-types'

export type MioUninstallApi = {
  /** Read-only: what the cleanup would change on this machine. */
  getPlan: () => Promise<MioUninstallPlan>
  /** Runs one step and returns the whole plan with that step's entries updated. */
  runStep: (args: MioUninstallRunStepArgs) => Promise<MioUninstallPlan>
  finish: (action: MioUninstallFinishAction) => Promise<void>
}
