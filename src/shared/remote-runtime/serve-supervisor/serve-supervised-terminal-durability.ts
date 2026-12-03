/** Set by `mio serve` on its miod child: '1' when a service manager supervises it, '' otherwise. */
export const MIO_SERVE_SUPERVISED_ENV = 'MIO_SERVE_SUPERVISED'

/** EX_TEMPFAIL: a supervised miod had no terminal daemon, so its terminals would die on restart. */
export const MIOD_EXIT_TERMINALS_NOT_DURABLE = 75
