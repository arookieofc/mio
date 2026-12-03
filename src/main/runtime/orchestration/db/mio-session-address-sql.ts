import { MIO_SESSION_ADDRESS_PREFIX } from '../../../../shared/agent-session/identity/mio-session-address-prefix'

/** Format bare ids as session addresses (NULL stays NULL); never strip addresses and risk matching handles or Runs. */
export function mioSessionAddressSql(mioSessionIdSql: string): string {
  return `('${MIO_SESSION_ADDRESS_PREFIX}' || ${mioSessionIdSql})`
}

/** The bare id a session address names, NULL for anything else; comparing ids lets the id index serve. */
export function mioSessionIdOfAddressSql(addressSql: string): string {
  return `(CASE WHEN substr(${addressSql}, 1, ${MIO_SESSION_ADDRESS_PREFIX.length}) = '${MIO_SESSION_ADDRESS_PREFIX}'
    THEN substr(${addressSql}, ${MIO_SESSION_ADDRESS_PREFIX.length + 1}) END)`
}
