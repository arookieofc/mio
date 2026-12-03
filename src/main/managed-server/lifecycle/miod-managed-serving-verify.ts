import { resolveEnvironment } from '../../../shared/remote-runtime/host-store/runtime-environment-store'
import type { MiodManagedServing } from './miod-managed-serving'
import { verifyManagedTunnelServing } from './miod-managed-tunnel'

/** Return unverifiable on failures rather than throwing. */
export function verifyMiodManagedServing(
  userDataPath: string,
  selector: string
): Promise<MiodManagedServing> {
  return Promise.resolve()
    .then(async () => verifyManagedTunnelServing(await resolveEnvironment(userDataPath, selector)))
    .catch((error: unknown) => ({ state: 'unverifiable', detail: String(error) }))
}
