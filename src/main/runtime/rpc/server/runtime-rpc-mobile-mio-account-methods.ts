/** The host's own Mio account sign-in, which a phone runs on the host it names; spread into the
 *  execution-host routes. Signing in/out needs the same power as running commands on the host. */
export const MOBILE_MIO_ACCOUNT_RPC_METHODS = [
  'mioAccount.selectOrg',
  'mioAccount.signIn.cancel',
  'mioAccount.signIn.complete',
  'mioAccount.signIn.start',
  'mioAccount.signIn.wait',
  'mioAccount.signOut',
  'mioAccount.status',
  'mioAccount.subscribe',
  'mioAccount.unsubscribe'
] as const
