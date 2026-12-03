import type { Store } from '../../loading-store/store'
import {
  listMiodMigrationSourceCutovers,
  setMiodMigrationJournalChangeListener
} from '../cutover-journals/miod-migration-cutover-journal'

export function installMiodMigrationScrollbackRetention(
  userDataPath: string,
  store: Pick<Store, 'syncMiodMigrationScrollbackRetention'>
): void {
  const sync = (path: string): void => {
    try {
      // Retain bytes until durable commit/abort; closed tabs must still upload on retry.
      const pending = listMiodMigrationSourceCutovers(path).filter(
        (cutover) => cutover.phase === 'source-fenced' || cutover.phase === 'destination-staged'
      )
      store.syncMiodMigrationScrollbackRetention(pending.map((cutover) => cutover.manifest))
    } catch (error) {
      // An unreadable journal keeps whatever is held; releasing on a guess could lose bytes.
      console.warn('[miod-migration] Could not sync scrollback retention:', error)
    }
  }
  setMiodMigrationJournalChangeListener(sync)
  sync(userDataPath)
}
