import type { RetainedProjectSession } from './retained-project-sessions-registry'
import {
  serializeRetainedProjectSession,
  type PersistedRetainedRecord
} from './retained-project-sessions-codec'
import { deserializeRetainedProjectSession } from './retained-project-sessions-deserialize'

export const RETAINED_PROJECT_SESSIONS_STORAGE_KEY = 'mio.sidebar.retainedProjectSessions.v1'
export const RETAINED_SESSIONS_CAP = 200

const STORAGE_VERSION = 1

type PersistedRetainedEnvelope = {
  version: typeof STORAGE_VERSION
  sessions: PersistedRetainedRecord[]
}

function getStorage(): Storage | null {
  try {
    return typeof window !== 'undefined' && window.localStorage ? window.localStorage : null
  } catch {
    return null
  }
}

function isEnvelope(value: unknown): value is { version: number; sessions: unknown[] } {
  return (
    typeof value === 'object' &&
    value !== null &&
    !Array.isArray(value) &&
    'version' in value &&
    value.version === STORAGE_VERSION &&
    'sessions' in value &&
    Array.isArray(value.sessions)
  )
}

export function readPersistedRetainedProjectSessions(): RetainedProjectSession[] {
  const storage = getStorage()
  if (!storage) {
    return []
  }
  let raw: string | null = null
  try {
    raw = storage.getItem(RETAINED_PROJECT_SESSIONS_STORAGE_KEY)
  } catch {
    return []
  }
  if (!raw) {
    return []
  }
  try {
    const parsed: unknown = JSON.parse(raw)
    if (!isEnvelope(parsed)) {
      return []
    }
    const deduped = new Map<string, RetainedProjectSession>()
    for (const item of parsed.sessions) {
      const record = deserializeRetainedProjectSession(item)
      if (!record) {
        continue
      }
      deduped.delete(record.paneKey)
      deduped.set(record.paneKey, record)
    }
    const values = Array.from(deduped.values())
    return values.length > RETAINED_SESSIONS_CAP ? values.slice(-RETAINED_SESSIONS_CAP) : values
  } catch {
    return []
  }
}

export function writePersistedRetainedProjectSessions(
  records: readonly RetainedProjectSession[]
): void {
  const storage = getStorage()
  if (!storage) {
    return
  }
  if (records.length === 0) {
    try {
      storage.removeItem(RETAINED_PROJECT_SESSIONS_STORAGE_KEY)
    } catch {
      // Ignore storage failures in restricted contexts.
    }
    return
  }
  let sessions = records.slice(-RETAINED_SESSIONS_CAP).map(serializeRetainedProjectSession)
  while (sessions.length > 0) {
    try {
      const envelope: PersistedRetainedEnvelope = { version: STORAGE_VERSION, sessions }
      storage.setItem(RETAINED_PROJECT_SESSIONS_STORAGE_KEY, JSON.stringify(envelope))
      return
    } catch {
      if (sessions.length === 1) {
        return
      }
      sessions = sessions.slice(Math.ceil(sessions.length / 2))
    }
  }
}

export function clearPersistedRetainedProjectSessions(): void {
  const storage = getStorage()
  if (!storage) {
    return
  }
  try {
    storage.removeItem(RETAINED_PROJECT_SESSIONS_STORAGE_KEY)
  } catch {
    // Ignore storage failures in restricted contexts.
  }
}
