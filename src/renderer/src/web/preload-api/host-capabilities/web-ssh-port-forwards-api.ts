import type { PreloadApi } from '../../../../../shared/desktop-api/api-types'
import type {
  EnrichedDetectedPort,
  PortForwardEntry,
  UnrestoredPortForward
} from '../../../../../shared/remote-runtime/ssh/ssh-types'
import { hasRuntimeRpcErrorCode } from '../../../../../shared/remote-runtime/rpc/runtime-rpc-error-code'
import { callRuntimeResult } from '../../runtime/client/web-runtime-calls'
import { requireActiveEnvironmentOrNull } from '../../runtime/client/web-runtime-session'
import { webSshEventFanout } from './web-ssh-events'

const PORT_FORWARD_TIMEOUT_MS = 20_000

async function callOrFallbackOnUnsupported<T>(
  method: string,
  params: unknown,
  fallback: T
): Promise<T> {
  if (!requireActiveEnvironmentOrNull()) {
    return fallback
  }
  try {
    return await callRuntimeResult<T>(method, params, PORT_FORWARD_TIMEOUT_MS)
  } catch (error) {
    if (hasRuntimeRpcErrorCode(error, 'method_not_found')) {
      return fallback
    }
    throw error
  }
}

export function createWebSshPortForwardsApi(): Pick<
  PreloadApi['ssh'],
  | 'addPortForward'
  | 'ensurePortForward'
  | 'updatePortForward'
  | 'removePortForward'
  | 'listPortForwards'
  | 'listUnrestoredPortForwards'
  | 'removeSavedPortForward'
  | 'listDetectedPorts'
  | 'onPortForwardsChanged'
> {
  return {
    addPortForward: (args) =>
      callRuntimeResult<PortForwardEntry>('ssh.addPortForward', args, PORT_FORWARD_TIMEOUT_MS),
    ensurePortForward: (args) =>
      callRuntimeResult<{ entry: PortForwardEntry; created: boolean }>(
        'ssh.ensurePortForward',
        args,
        PORT_FORWARD_TIMEOUT_MS
      ),
    updatePortForward: (args) =>
      callRuntimeResult<PortForwardEntry>('ssh.updatePortForward', args, PORT_FORWARD_TIMEOUT_MS),
    removePortForward: (args) =>
      callRuntimeResult<PortForwardEntry | null>(
        'ssh.removePortForward',
        args,
        PORT_FORWARD_TIMEOUT_MS
      ),
    listPortForwards: (args) =>
      callOrFallbackOnUnsupported<PortForwardEntry[]>('ssh.listPortForwards', args ?? {}, []),
    listUnrestoredPortForwards: (args) =>
      callOrFallbackOnUnsupported<UnrestoredPortForward[]>(
        'ssh.listUnrestoredPortForwards',
        args,
        []
      ),
    removeSavedPortForward: async (args) => {
      if (!requireActiveEnvironmentOrNull()) {
        return
      }
      await callRuntimeResult('ssh.removeSavedPortForward', args, PORT_FORWARD_TIMEOUT_MS)
    },
    listDetectedPorts: (args) =>
      callOrFallbackOnUnsupported<EnrichedDetectedPort[]>('ssh.listDetectedPorts', args, []),
    onPortForwardsChanged: (callback) => webSshEventFanout.onPortForwardsChanged(callback)
  }
}
