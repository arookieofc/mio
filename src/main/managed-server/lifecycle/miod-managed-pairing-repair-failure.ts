export const MIOD_PAIRING_REPAIR_FAILED_CODE = 'miod_pairing_repair_failed'

export class MiodManagedPairingRepairFailedError extends Error {
  readonly code = MIOD_PAIRING_REPAIR_FAILED_CODE
  constructor(reason: string) {
    super(
      `${MIOD_PAIRING_REPAIR_FAILED_CODE}: the Mio server on this host no longer accepts this ` +
        `computer, and Mio couldn't pair with it again over SSH: ${reason}. Nothing on the host ` +
        `was stopped; its terminals can't be verified until Mio pairs again. Connect again to retry.`
    )
    this.name = 'MiodManagedPairingRepairFailedError'
  }
}
