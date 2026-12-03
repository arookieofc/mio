import { mioSessionAddressSql } from '../mio-session-address-sql'
import type { MioSessionId } from '../../../../../shared/agent-session/identity/mio-session-address'
import type { RunRow } from '../orchestration-records'

type RunCoordinatorMioSessionFields = Pick<
  RunRow,
  'coordinator_mio_session_id' | 'coordinator_mio_session_id_generation' | 'consumer_generation'
>

/** Count a coordinator session id only at its stamped consumer generation; older writers bump generation without clearing it. */
export function currentRunCoordinatorMioSessionId(
  run: RunCoordinatorMioSessionFields
): MioSessionId | null {
  return run.coordinator_mio_session_id_generation === run.consumer_generation
    ? run.coordinator_mio_session_id
    : null
}

/** The same rule in SQL, for a `runs` row named `row` (a table name, alias, or `NEW`). */
export function currentRunCoordinatorMioSessionIdSql(row: string): string {
  return `(CASE WHEN ${row}.coordinator_mio_session_id_generation = ${row}.consumer_generation
    THEN ${row}.coordinator_mio_session_id END)`
}

/** The coordinator's `mio_session_id:<id>` address in SQL; NULL when it has no current Mio session id. */
export function currentRunCoordinatorSessionAddressSql(row: string): string {
  return mioSessionAddressSql(currentRunCoordinatorMioSessionIdSql(row))
}
