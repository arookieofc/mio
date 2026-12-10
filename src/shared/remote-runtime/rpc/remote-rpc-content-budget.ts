import { REMOTE_RUNTIME_MAX_OUTBOUND_JSON_BYTES } from '../remote-runtime-memory-limits'
import {
  JsonStringifyByteLimitError,
  jsonStringContentBytes,
  stringifyJsonWithinByteLimit
} from '../../json-stream/node-bounded-json-stringify'

// Reserve fixed/future reply metadata; separately charge arbitrary echoed request IDs.
const OUTBOUND_ENVELOPE_RESERVE_BYTES = 4 * 1024
const MAX_JSON_STRING_ESCAPE_EXPANSION = 6
type CachedResultBytes = {
  skeleton: string
  stringFields: readonly { name: string; value: string }[]
  rawStringBytes: number
  byteLength?: number
}
const cachedResultBytes = new WeakMap<object, CachedResultBytes>()

/** Ceiling for content in one RPC reply before charging its request id. */
export const REMOTE_RPC_MAX_CONTENT_BYTES =
  REMOTE_RUNTIME_MAX_OUTBOUND_JSON_BYTES - OUTBOUND_ENVELOPE_RESERVE_BYTES

/** Content budget after charging the JSON-encoded request id echoed by the reply. */
export function remoteRpcContentBudget(requestId: string): number {
  const requestIdBytes = Buffer.byteLength(JSON.stringify(requestId), 'utf8')
  return Math.max(0, REMOTE_RPC_MAX_CONTENT_BYTES - requestIdBytes)
}

/** Whether a complete RPC result exceeds its request-scoped content budget. */
export function remoteRpcResultExceedsContentBudget(
  result: unknown,
  maxBytes: number,
  largeStringFields: readonly string[] = []
): boolean {
  const stringFields: { name: string; value: string }[] = []
  let measuredResult = result
  if (result !== null && typeof result === 'object' && largeStringFields.length > 0) {
    const skeleton = { ...(result as Record<string, unknown>) }
    for (const field of largeStringFields) {
      const value = skeleton[field]
      if (typeof value === 'string') {
        stringFields.push({ name: field, value })
        skeleton[field] = ''
      }
    }
    measuredResult = skeleton
  }

  let skeletonBytes: number
  let serializedSkeleton: string
  try {
    const measurement = stringifyJsonWithinByteLimit(measuredResult, maxBytes)
    skeletonBytes = measurement.byteLength
    serializedSkeleton = measurement.serialized
  } catch (error) {
    if (error instanceof JsonStringifyByteLimitError) {
      return true
    }
    throw error
  }

  let rawBytes: number | undefined
  if (result !== null && typeof result === 'object') {
    const cached = cachedResultBytes.get(result)
    if (
      cached?.skeleton === serializedSkeleton &&
      cached.stringFields.length === stringFields.length &&
      cached.stringFields.every(
        (field, index) =>
          field.name === stringFields[index]?.name && field.value === stringFields[index]?.value
      )
    ) {
      if (cached.byteLength !== undefined) {
        return cached.byteLength > maxBytes
      }
      const remainingBytes = maxBytes - skeletonBytes
      if (cached.rawStringBytes * MAX_JSON_STRING_ESCAPE_EXPANSION <= remainingBytes) {
        return false
      }
      if (cached.rawStringBytes > remainingBytes) {
        return true
      }
      rawBytes = cached.rawStringBytes
    }
  }

  const remainingBytes = maxBytes - skeletonBytes
  if (rawBytes === undefined) {
    rawBytes = 0
    for (const field of stringFields) {
      rawBytes += Buffer.byteLength(field.value, 'utf8')
    }
    if (result !== null && typeof result === 'object') {
      cachedResultBytes.set(result, {
        skeleton: serializedSkeleton,
        stringFields,
        rawStringBytes: rawBytes
      })
    }
  }
  if (rawBytes * MAX_JSON_STRING_ESCAPE_EXPANSION <= remainingBytes) {
    return false
  }
  if (rawBytes > remainingBytes) {
    return true
  }

  let encodedBytes = 0
  for (const field of stringFields) {
    encodedBytes += jsonStringContentBytes(field.value)
  }
  if (result !== null && typeof result === 'object') {
    cachedResultBytes.set(result, {
      skeleton: serializedSkeleton,
      stringFields,
      rawStringBytes: rawBytes,
      byteLength: skeletonBytes + encodedBytes
    })
  }
  return encodedBytes > remainingBytes
}
