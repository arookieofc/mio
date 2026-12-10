import { parseRemoteRuntimeJsonText } from '../../../../../shared/remote-runtime/requests/remote-runtime-request-frames'

function isJsonObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

/** Parses an e2ee_hello frame; malformed frames and non-object JSON are rejected. */
export function parseMobileE2EEHello(raw: string): Record<string, unknown> | null {
  try {
    const parsed = parseRemoteRuntimeJsonText(raw)
    return isJsonObject(parsed) ? { ...parsed } : null
  } catch {
    return null
  }
}
