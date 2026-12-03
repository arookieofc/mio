import type { ProfileStateStorageClassification } from '../../persistence/profile-state/database/profile-state-storage-classification'

/** Exclude paths, profile IDs and serialized state from fleet telemetry. */
export type MiodProfileStateAuthoritySelection = {
  backend: 'sqlite'
  classification: ProfileStateStorageClassification
  authority_mode: 'sqlite-established'
  runtime: 'miod'
  migrated: boolean
}

type MiodProfileStateTelemetrySink = (line: string) => void

export function formatMiodProfileStateAuthoritySelected(
  selection: MiodProfileStateAuthoritySelection
): string {
  // Select fields explicitly so structural typing cannot leak extra runtime data.
  return `[miod-telemetry] ${JSON.stringify({
    event: 'profile_state_authority_selected',
    backend: selection.backend,
    classification: selection.classification,
    authority_mode: selection.authority_mode,
    runtime: selection.runtime,
    migrated: selection.migrated
  })}`
}

/** Use stderr without desktop dependencies; telemetry failures must not block serving. */
export function emitMiodProfileStateAuthoritySelected(
  selection: MiodProfileStateAuthoritySelection,
  sink: MiodProfileStateTelemetrySink = (line) => console.error(line)
): void {
  try {
    sink(formatMiodProfileStateAuthoritySelected(selection))
  } catch {}
}
