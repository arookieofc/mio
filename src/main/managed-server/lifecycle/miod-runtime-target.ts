import type { NodeRuntimeTarget } from '../../../shared/node-runtime/node-runtime-pin'
import { resolveMiodDeploymentTargetFacts } from '../install/miod-deployment-target'
import { MiodHostUnsupportedError } from '../../miod/diagnostics/miod-host-unavailable'
import type { MiodHostTransport } from '../install/miod-host-transport'
import { pinnedRuntimeTargetForHost } from '../install/pinned-runtime-host-target'
import type { RemoteHostPlatform } from '../../ssh/remote-host/ssh-remote-platform'

/** Lets a caller that knows the host kind add its own fix; the message is the one SSH shows. */
export class MiodHostGlibcUnsupportedError extends MiodHostUnsupportedError {
  constructor(target: string, glibc: string) {
    super(`No Mio runtime supports ${target} with glibc ${glibc}.`)
  }
}

export async function resolveMiodRuntimeTarget(options: {
  conn: MiodHostTransport
  host: RemoteHostPlatform
  signal?: AbortSignal
  exec?: (command: string) => Promise<string>
}): Promise<NodeRuntimeTarget> {
  const facts = await resolveMiodDeploymentTargetFacts(options)
  const target = pinnedRuntimeTargetForHost(facts)
  if (!target) {
    const glibc = facts.glibc ? `${facts.glibc.major}.${facts.glibc.minor}` : 'unknown'
    throw new MiodHostGlibcUnsupportedError(facts.target, glibc)
  }
  return target
}
