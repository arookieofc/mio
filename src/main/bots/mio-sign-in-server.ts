import { hostname } from 'node:os'
import type { MioSignInServer } from '../../shared/bots/host-mio-sign-in'

/** This host's name for its signed-out copy when it is a headless Mio server (`mio serve`, miod),
 *  as `mio auth login` names it; null on a computer with Mio's window. */
export function mioSignInServer(runtime: { servesWithoutWindow(): boolean }): MioSignInServer {
  return runtime.servesWithoutWindow() ? hostname().slice(0, 256) : null
}
