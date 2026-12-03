import { hostMallocTunablesLaunchEnv } from '../../memory/host-malloc-tunables'
import type { MiodHostTransport } from '../../managed-server/install/miod-host-transport'

/** An older slot would leak GLIBC_TUNABLES to user shells, so only this build's own slot gets it. */
export function withOwnBuildLaunchEnv<T extends MiodHostTransport>(
  conn: T,
  ownBuildVersion: () => string | null
): T {
  const miodLaunchEnv: MiodHostTransport['miodLaunchEnv'] = async (launch) => [
    ...((await conn.miodLaunchEnv?.(launch)) ?? []),
    ...(launch.fullVersion === ownBuildVersion() ? hostMallocTunablesLaunchEnv() : [])
  ]
  // Delegate rather than spread so prototype methods survive; #private fields would still need explicit forwarding.
  return Object.create(conn, { miodLaunchEnv: { value: miodLaunchEnv } })
}
