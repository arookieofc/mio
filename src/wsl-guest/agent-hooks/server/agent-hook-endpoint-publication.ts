// Endpoint-file publication and PTY env construction for the relay hook server:
// the loopback coordinates agents POST to, written for hook-script discovery.
import {
  MIO_HOOK_PROTOCOL_VERSION,
  MIO_HOOK_RAW_JSON_TRANSPORT
} from '../../../shared/agent-hook-listener/configuration/agent-hook-types'
import { writeEndpointFile } from '../../../shared/agent-hook-listener/transport/endpoint-publication'
import { buildRelayHookPtyEnv } from './agent-hook-endpoint-coordinates'

export type RelayHookEndpointState = {
  port: number
  token: string
  env: string
  endpointDir: string
  endpointFilePath: string
  endpointFileWritten: boolean
}

export async function publishRelayHookEndpointFile(
  state: RelayHookEndpointState
): Promise<boolean> {
  if (state.port <= 0 || !state.token) {
    state.endpointFileWritten = false
    return false
  }
  const port = state.port
  const token = state.token
  const ok = await writeEndpointFile(state.endpointDir, state.endpointFilePath, {
    port,
    token,
    env: state.env,
    version: MIO_HOOK_PROTOCOL_VERSION,
    openCodeTui: true,
    transport: MIO_HOOK_RAW_JSON_TRANSPORT
  })
  if (state.port === port && state.token === token) {
    state.endpointFileWritten = ok
  }
  return state.endpointFileWritten
}

/** Env vars to inject into relay-spawned PTYs so the hook script/plugin POSTs back to this loopback server. */
export function buildRelayHookServerPtyEnv(state: RelayHookEndpointState): Record<string, string> {
  return buildRelayHookPtyEnv({
    port: state.port,
    token: state.token,
    env: state.env,
    endpointFilePath: state.endpointFilePath,
    endpointFileWritten: state.endpointFileWritten
  })
}
