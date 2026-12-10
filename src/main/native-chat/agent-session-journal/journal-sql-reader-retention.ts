import type { JournalReaderAdmissionStats } from './journal-sql-reader-admission'

export type JournalReaderRetention = JournalReaderAdmissionStats & {
  /** Charged reply bytes readers posted that main has not consumed. */
  outstandingBytes: number
}

type RetentionSource = { retention(): JournalReaderRetention }

const pools = new Set<WeakRef<RetentionSource>>()

export function trackJournalReaderRetention(pool: RetentionSource): void {
  pools.add(new WeakRef(pool))
}
