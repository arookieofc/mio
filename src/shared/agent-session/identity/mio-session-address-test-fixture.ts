import { isMioSessionId, type MioSessionId } from './mio-session-address'

/** A literal Mio session id for a test, checked by the same predicate production uses. */
export function testMioSessionId(id: string): MioSessionId {
  if (!isMioSessionId(id)) {
    throw new Error(`Not an Mio session id: ${id}`)
  }
  return id
}
