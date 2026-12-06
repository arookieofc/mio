import { randomUUID } from 'node:crypto'
import { chmod, mkdir, rename, unlink, writeFile } from 'node:fs/promises'
import { join } from 'node:path'

import { sweepStaleAgentHookEndpointTemps } from './agent-hook-endpoint-temp-cleanup'

export function getEndpointFileName(): string {
  // Use native sourceable extensions: POSIX .env / Windows .cmd; OpenCode accepts both.
  return process.platform === 'win32' ? 'endpoint.cmd' : 'endpoint.env'
}

export function isShellSafeEndpointValue(value: string): boolean {
  // Shell-sourced values must be safe and nonempty or KEY= would clear inherited state.
  return /^[A-Za-z0-9._:/-]+$/.test(value)
}

export type EndpointFileFields = {
  port: number
  token: string
  env: string
  version: string
  transport?: string
  openCodeTui?: boolean
}

/** Atomically publish; false lets callers fall back to PTY env. Keep aligned with AgentHookServer.writeEndpointFile. */
export async function writeEndpointFile(
  endpointDir: string,
  finalPath: string,
  fields: EndpointFileFields
): Promise<boolean> {
  const tmpPath = join(endpointDir, `.endpoint-${process.pid}-${randomUUID()}.tmp`)
  const prefix = process.platform === 'win32' ? 'set ' : ''
  const valuesToWrite: [string, string][] = [
    ['MIO_AGENT_HOOK_PORT', String(fields.port)],
    ['MIO_AGENT_HOOK_TOKEN', fields.token],
    ['MIO_AGENT_HOOK_ENV', fields.env],
    ['MIO_AGENT_HOOK_VERSION', fields.version]
  ]
  if (fields.transport) {
    valuesToWrite.push(['MIO_AGENT_HOOK_TRANSPORT', fields.transport])
  }
  if (fields.openCodeTui) {
    valuesToWrite.push(['MIO_AGENT_HOOK_OPENCODE_TUI', '1'])
  }
  for (const [key, value] of valuesToWrite) {
    if (!isShellSafeEndpointValue(value)) {
      console.error(
        `[agent-hooks] refusing to write endpoint file: ${key} contains ` +
          'characters unsafe for shell sourcing. Falling back to PTY env.'
      )
      return false
    }
  }
  const lines = [...valuesToWrite.map(([key, value]) => `${prefix}${key}=${value}`), '']
  let tmpWritten = false
  try {
    // Keep the endpoint directory owner-only to hide this install from other local users.
    await mkdir(endpointDir, { recursive: true, mode: 0o700 })
    if (process.platform !== 'win32') {
      // Creation mode does not repair existing directories; chmod them on POSIX.
      try {
        await chmod(endpointDir, 0o700)
      } catch {
        // best-effort
      }
    }
    // Bound crash-orphan sweeps even in tampered directories.
    await sweepStaleAgentHookEndpointTemps(endpointDir)
    const separator = process.platform === 'win32' ? '\r\n' : '\n'
    await writeFile(tmpPath, lines.join(separator), { mode: 0o600 })
    tmpWritten = true
    await rename(tmpPath, finalPath)
    return true
  } catch (err) {
    console.error('[agent-hooks] failed to write endpoint file:', err)
    if (tmpWritten) {
      try {
        await unlink(tmpPath)
      } catch {
        // tmp may already be gone
      }
    }
    return false
  }
}
