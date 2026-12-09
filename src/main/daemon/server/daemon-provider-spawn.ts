import { basename, isAbsolute } from 'node:path'
import { spawnProviderOwner } from '../../provider-process/provider-owner-spawn'
import { hostedProviderOwners } from './hosted-provider-owners'
import type {
  HostedProviderSpawn,
  HostedProviderSpawnResult
} from '../protocol/daemon-provider-process-protocol'

const PROVIDER_OWNER_EXECUTABLE = 'mio-provider-exec'

const launchString = (value: unknown): value is string =>
  typeof value === 'string' && !value.includes('\0')

function validLaunch(spec: HostedProviderSpawn | undefined): spec is HostedProviderSpawn {
  return (
    !!spec &&
    typeof spec.nonce === 'string' &&
    /^[a-f0-9]{64}$/.test(spec.nonce) &&
    launchString(spec.path) &&
    isAbsolute(spec.path) &&
    launchString(spec.program) &&
    isAbsolute(spec.program) &&
    basename(spec.program) === PROVIDER_OWNER_EXECUTABLE &&
    Array.isArray(spec.args) &&
    spec.args.every(launchString) &&
    launchString(spec.cwd) &&
    !!spec.env &&
    typeof spec.env === 'object' &&
    Object.entries(spec.env).every(([key, value]) => launchString(key) && launchString(value))
  )
}

/** Starts the app's native owner under this host for attribution; the app keeps every pipe end. */
export async function spawnHostedProvider(
  spec: HostedProviderSpawn | undefined,
  accepting: boolean
): Promise<HostedProviderSpawnResult> {
  if (!accepting) {
    throw new Error('Provider host unavailable')
  }
  if (!validLaunch(spec)) {
    throw new Error('Invalid provider launch')
  }
  return spawnProviderOwner(spec, (child, pid) => {
    if (typeof pid !== 'number') {
      const { code = 'UNKNOWN', path } = pid
      return { spawnError: { code, ...(typeof path === 'string' ? { path } : {}) } }
    }
    hostedProviderOwners.add(pid)
    child.once('exit', () => hostedProviderOwners.delete(pid))
    return { pid }
  })
}
