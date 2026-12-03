import { isAgentSessionId } from '../lifecycle/agent-session-record'
import { isTerminalHandle } from '../../terminal/terminal-handle-prefix'
import { MIO_SESSION_ADDRESS_PREFIX } from './mio-session-address-prefix'

/** Mio-minted structured session identity (record id/MIO_AGENT_SESSION_ID), never provider identity. Orchestration stores bare lineage-root ids after /clear,
 * not live replacement ids; derive mail spelling mio_session_id:<id> alongside run:/dispatch: addresses.
 * Resolve execution location from records. PTYs have no id today; never use pane keys because later agents inherit panes. */

declare const mioSessionIdBrand: unique symbol
declare const mioSessionAddressBrand: unique symbol

/** A bare Mio session id; only `isMioSessionId` and `parseMioSessionAddress` produce one. */
export type MioSessionId = string & { readonly [mioSessionIdBrand]: true }
/** An `mio_session_id:<id>` mail address; only `formatMioSessionAddress` produces one. */
export type MioSessionAddress = string & { readonly [mioSessionAddressBrand]: true }

export function isMioSessionId(id: string): id is MioSessionId {
  return isAgentSessionId(id) && !isTerminalHandle(id)
}

/** A plain random UUID; the agent is on the record, never in the ID. */
export function createMioSessionId(randomUuid: () => string): MioSessionId {
  const id = randomUuid()
  // Always true for a UUID; the check brands the id without a type assertion.
  if (!isMioSessionId(id)) {
    throw new Error(`Not an Mio session id: ${id}`)
  }
  return id
}

export function formatMioSessionAddress(mioSessionId: MioSessionId): MioSessionAddress {
  const address = `${MIO_SESSION_ADDRESS_PREFIX}${mioSessionId}`
  // Always true for a checked id; the check brands the address without a type assertion.
  if (!isMioSessionAddress(address)) {
    throw new Error(`Not an Mio session id: ${mioSessionId}`)
  }
  return address
}

/** The bare Mio session id of an `mio_session_id:<id>` address; anything else reads as null. */
export function parseMioSessionAddress(address: string | null | undefined): MioSessionId | null {
  if (!address?.startsWith(MIO_SESSION_ADDRESS_PREFIX)) {
    return null
  }
  const id = address.slice(MIO_SESSION_ADDRESS_PREFIX.length)
  return isMioSessionId(id) ? id : null
}

function isMioSessionAddress(address: string): address is MioSessionAddress {
  return parseMioSessionAddress(address) !== null
}
