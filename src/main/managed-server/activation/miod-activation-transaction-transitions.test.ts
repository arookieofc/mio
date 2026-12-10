import { describe, expect, it } from 'vitest'
import { InvariantViolationError } from '../../../shared/invariants/runtime-invariant'
import type { MiodActivationRecord } from './miod-activation-record'
import {
  createMiodActivationTransaction,
  withMiodActivationCandidateReady,
  withMiodActivationIncumbentStopped,
  withMiodActivationSnapshot
} from './miod-activation-transaction-transitions'

const RECORD_BEFORE: MiodActivationRecord = {
  schemaVersion: 1,
  active: '1.0.0',
  previous: null,
  activatedAt: '2026-01-01T00:00:00.000Z',
  snapshot: null
}

const RECORD_AFTER: MiodActivationRecord = {
  schemaVersion: 1,
  active: '1.1.0',
  previous: '1.0.0',
  activatedAt: '2026-01-01T00:01:00.000Z',
  snapshot: null
}

describe('miod activation transaction phase invariants', () => {
  it('allows only the monotonic phase progression and rejects skipped or mismatched transitions', () => {
    const t0 = new Date('2026-01-01T00:00:00.000Z')
    const t1 = new Date('2026-01-01T00:00:10.000Z')
    const t2 = new Date('2026-01-01T00:00:20.000Z')
    const t3 = new Date('2026-01-01T00:00:30.000Z')

    const prepared = createMiodActivationTransaction({
      transactionId: 'tx-1',
      candidateVersion: '1.1.0',
      recordBefore: RECORD_BEFORE,
      snapshotDirName: 'snap-1',
      now: t0
    })

    expect(() => withMiodActivationSnapshot(prepared, 'captured', t1)).toThrow(
      InvariantViolationError
    )
    expect(() => withMiodActivationCandidateReady(prepared, RECORD_AFTER, t1)).toThrow(
      InvariantViolationError
    )

    const stopped = withMiodActivationIncumbentStopped(prepared, t1)
    expect(() => withMiodActivationIncumbentStopped(stopped, t2)).toThrow(InvariantViolationError)
    expect(() => withMiodActivationCandidateReady(stopped, RECORD_AFTER, t2)).toThrow(
      InvariantViolationError
    )

    const snapshotted = withMiodActivationSnapshot(stopped, 'captured', t2)
    expect(() => withMiodActivationSnapshot(snapshotted, 'empty', t3)).toThrow(
      InvariantViolationError
    )
    expect(() => withMiodActivationCandidateReady(snapshotted, RECORD_BEFORE, t3)).toThrow(
      InvariantViolationError
    )

    const ready = withMiodActivationCandidateReady(snapshotted, RECORD_AFTER, t3)
    expect(ready.phase).toBe('candidate-ready')
    expect(ready.recordAfter).toEqual(RECORD_AFTER)
  })
})
