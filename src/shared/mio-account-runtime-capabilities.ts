// Host-advertised: mioAccount.* lets a client sign this host's Mio account in and out.
export const MIO_ACCOUNT_SERVER_SIGN_IN_RUNTIME_CAPABILITY =
  'mio-account.server-sign-in.v1' as const

// Host-advertised: `mioAccount.signIn.start` takes `approveInBrowser`, so nothing is pasted back.
export const MIO_ACCOUNT_APPROVE_IN_BROWSER_RUNTIME_CAPABILITY =
  'mio-account.server-sign-in.approve-in-browser.v1' as const
