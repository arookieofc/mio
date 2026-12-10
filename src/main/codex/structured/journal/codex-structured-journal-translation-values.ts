export function readCodexJournalRecord(value: unknown): Record<string, unknown> {
  return typeof value === 'object' && value !== null ? (value as Record<string, unknown>) : {}
}

export { readNonEmptyStringField as readCodexJournalString } from '../../../../shared/records/as-record'
