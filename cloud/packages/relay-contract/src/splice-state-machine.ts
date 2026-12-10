export const SPLICE_STATE = {
  PRE_AUTH_ADMITTED: 'pre-auth-admitted',
  CREDENTIAL_LEASE_RESERVED: 'credential-lease-reserved',
  HOST_NOTIFIED: 'host-notified',
  ATTACH_PENDING: 'attach-pending',
  HOST_ATTACHED: 'host-attached',
  CLIENT_ACKNOWLEDGED: 'client-acknowledged',
  SPLICED: 'spliced',
  E2EE_CONFIRMABLE: 'e2ee-confirmable',
  TEARDOWN: 'teardown'
} as const

export type SpliceState = (typeof SPLICE_STATE)[keyof typeof SPLICE_STATE]

export const SPLICE_STATE_TRANSITIONS: Readonly<Record<SpliceState, readonly SpliceState[]>> = {
  [SPLICE_STATE.PRE_AUTH_ADMITTED]: [
    SPLICE_STATE.CREDENTIAL_LEASE_RESERVED,
    SPLICE_STATE.TEARDOWN
  ],
  [SPLICE_STATE.CREDENTIAL_LEASE_RESERVED]: [SPLICE_STATE.HOST_NOTIFIED, SPLICE_STATE.TEARDOWN],
  [SPLICE_STATE.HOST_NOTIFIED]: [SPLICE_STATE.ATTACH_PENDING, SPLICE_STATE.TEARDOWN],
  [SPLICE_STATE.ATTACH_PENDING]: [SPLICE_STATE.HOST_ATTACHED, SPLICE_STATE.TEARDOWN],
  [SPLICE_STATE.HOST_ATTACHED]: [SPLICE_STATE.CLIENT_ACKNOWLEDGED, SPLICE_STATE.TEARDOWN],
  [SPLICE_STATE.CLIENT_ACKNOWLEDGED]: [SPLICE_STATE.SPLICED, SPLICE_STATE.TEARDOWN],
  [SPLICE_STATE.SPLICED]: [SPLICE_STATE.E2EE_CONFIRMABLE, SPLICE_STATE.TEARDOWN],
  [SPLICE_STATE.E2EE_CONFIRMABLE]: [SPLICE_STATE.TEARDOWN],
  [SPLICE_STATE.TEARDOWN]: []
}

export function canTransitionSpliceState(from: SpliceState, to: SpliceState): boolean {
  return SPLICE_STATE_TRANSITIONS[from].includes(to)
}

export function assertSpliceStateTransition(from: SpliceState, to: SpliceState): void {
  if (!canTransitionSpliceState(from, to)) {
    throw new Error(`Invalid splice state transition: ${from} -> ${to}`)
  }
}
