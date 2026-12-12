import { useCallback, useEffect, useSyncExternalStore } from 'react'
import { callRuntimeRpc } from '@/runtime/rpc/calls/runtime-rpc-call'
import type { MagpieStatusSnapshot } from '../../../../shared/magpie/magpie-types'
import type { RuntimeClientTarget } from '../../../../shared/remote-runtime/host-catalog/runtime-client-target'

const AVAILABLE_TTL_MS = 60_000
const UNAVAILABLE_TTL_MS = 15_000

type AvailabilityState = 'unknown' | 'available' | 'unavailable'

type AvailabilityEntry = {
  state: AvailabilityState
  updatedAt: number
  inFlight: Promise<boolean> | null
}

const cacheByTarget = new Map<string, AvailabilityEntry>()
const listenersByTarget = new Map<string, Set<() => void>>()

export function getMagpieAvailabilityTargetKey(target: RuntimeClientTarget): string {
  return target.kind === 'environment' ? `env:${target.environmentId}` : 'local'
}

function getOrCreateEntry(key: string): AvailabilityEntry {
  let entry = cacheByTarget.get(key)
  if (!entry) {
    entry = { state: 'unknown', updatedAt: 0, inFlight: null }
    cacheByTarget.set(key, entry)
  }
  return entry
}

function notifyTargetListeners(key: string): void {
  const listeners = listenersByTarget.get(key)
  if (!listeners) {
    return
  }
  for (const listener of listeners) {
    listener()
  }
}

function isEntryFresh(entry: AvailabilityEntry): boolean {
  if (entry.state === 'unknown') {
    return false
  }
  const ttl = entry.state === 'available' ? AVAILABLE_TTL_MS : UNAVAILABLE_TTL_MS
  return Date.now() - entry.updatedAt < ttl
}

function subscribeMagpieAvailability(key: string, listener: () => void): () => void {
  let listeners = listenersByTarget.get(key)
  if (!listeners) {
    listeners = new Set()
    listenersByTarget.set(key, listeners)
  }
  listeners.add(listener)
  return () => {
    const current = listenersByTarget.get(key)
    if (!current) {
      return
    }
    current.delete(listener)
    if (current.size === 0) {
      listenersByTarget.delete(key)
    }
  }
}

export function getCachedMagpieAvailability(target: RuntimeClientTarget): boolean {
  return cacheByTarget.get(getMagpieAvailabilityTargetKey(target))?.state === 'available'
}

export function publishMagpieAvailability(target: RuntimeClientTarget, available: boolean): void {
  const key = getMagpieAvailabilityTargetKey(target)
  const entry = getOrCreateEntry(key)
  const nextState: AvailabilityState = available ? 'available' : 'unavailable'
  const changed = entry.state !== nextState
  entry.state = nextState
  entry.updatedAt = Date.now()
  if (changed) {
    notifyTargetListeners(key)
  }
}

export function probeMagpieAvailability(
  target: RuntimeClientTarget,
  options: { force?: boolean } = {}
): Promise<boolean> {
  const key = getMagpieAvailabilityTargetKey(target)
  const entry = getOrCreateEntry(key)
  if (!options.force && isEntryFresh(entry)) {
    return Promise.resolve(entry.state === 'available')
  }
  if (entry.inFlight) {
    return entry.inFlight
  }
  const request = callRuntimeRpc<MagpieStatusSnapshot>(target, 'magpie.status', {})
    .then((snapshot) => Boolean(snapshot?.binary?.found))
    .catch(() => false)
    .then((available) => {
      entry.inFlight = null
      publishMagpieAvailability(target, available)
      return available
    })
  entry.inFlight = request
  return request
}

export function useIsMagpieAvailable(target: RuntimeClientTarget | null): boolean {
  const kind = target?.kind ?? null
  const environmentId = target?.kind === 'environment' ? target.environmentId : null
  const key =
    kind === 'environment' && environmentId
      ? `env:${environmentId}`
      : kind === 'local'
        ? 'local'
        : null

  const subscribe = useCallback(
    (listener: () => void) => (key ? subscribeMagpieAvailability(key, listener) : () => {}),
    [key]
  )
  const getSnapshot = useCallback(
    () => (key ? cacheByTarget.get(key)?.state === 'available' : false),
    [key]
  )
  const available = useSyncExternalStore(subscribe, getSnapshot, getSnapshot)

  useEffect(() => {
    if (!kind) {
      return
    }
    const resolvedTarget: RuntimeClientTarget =
      kind === 'environment' && environmentId
        ? { kind: 'environment', environmentId }
        : { kind: 'local' }
    const entry = getOrCreateEntry(getMagpieAvailabilityTargetKey(resolvedTarget))
    if (!isEntryFresh(entry)) {
      void probeMagpieAvailability(resolvedTarget)
    }
  }, [environmentId, kind])

  return available
}

export function resetMagpieAvailabilityCacheForTests(): void {
  cacheByTarget.clear()
  listenersByTarget.clear()
}
