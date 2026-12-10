import { getEnvironmentData, isMainThread, setEnvironmentData } from 'node:worker_threads'

/**
 * Each worker writes what it last posted to its parent into shared memory before posting, so the
 * main thread's diagnostics and the hang watchdog can name a sender even when the main thread is
 * stuck receiving that message. Fixed size: SLOTS workers, no allocation per send.
 */
export const LEDGER_KEY = 'mio.worker-send-ledger.v1'
export const LARGE_SEND_LOG_KEY = 'mio.worker-large-send-log.v1'
export const SLOTS = 48
export const SLOT_BYTES = 192
export const TEXT_BYTES = 40
export const OWNER = 0
export const LAST_DEPTH = 4
export const SENDS = 8
export const LAST_AT = 16
export const LAST_BYTES = 24
export const LAST_ITEMS = 32
export const MAX_BYTES = 40
export const HEAP_USED = 48
export const LAST_TRUNCATED = 56
export const ROLE = 64
export const LAST_KIND = ROLE + TEXT_BYTES
export const MAX_KIND = LAST_KIND + TEXT_BYTES
export const PRODUCED_BYTES = MAX_KIND + TEXT_BYTES

export type WorkerSendLedgerEntry = {
  role: string
  threadId: number
  sends: number
  /** Every send's walked bytes; a lower bound once a walk is cut short. */
  producedBytes: number
  lastAt: number
  lastKind: string
  lastItems: number
  lastBytes: number
  lastDepth: number
  lastTruncated: boolean
  maxKind: string
  maxBytes: number
  heapUsedMB: number
}

export function sharedLedger(): SharedArrayBuffer | undefined {
  const ledger = getEnvironmentData(LEDGER_KEY)
  return ledger instanceof SharedArrayBuffer ? ledger : undefined
}

export function ownerIndex(slot: number): number {
  return (slot * SLOT_BYTES + OWNER) / 4
}

/** Main thread, before spawning: workers created afterwards inherit the ledger. */
export function ensureWorkerSendLedger(): void {
  if (isMainThread && !sharedLedger()) {
    setEnvironmentData(LEDGER_KEY, new SharedArrayBuffer(SLOTS * SLOT_BYTES))
  }
}

/** Main thread: where workers append sends large enough to take down the receiver. */
export function setWorkerLargeSendLog(path: string): void {
  if (isMainThread) {
    setEnvironmentData(LARGE_SEND_LOG_KEY, path)
  }
}

function readText(view: DataView, offset: number): string {
  let text = ''
  for (let index = 0; index < TEXT_BYTES; index += 1) {
    const code = view.getUint8(offset + index)
    if (code === 0) {
      break
    }
    text += String.fromCharCode(code)
  }
  return text
}

/** Readers may see a slot mid-write; every field is independently meaningful. */
export function readWorkerSendLedger(): WorkerSendLedgerEntry[] {
  const ledger = sharedLedger()
  if (!ledger) {
    return []
  }
  const owners = new Int32Array(ledger)
  const entries: WorkerSendLedgerEntry[] = []
  for (let slot = 0; slot < SLOTS; slot += 1) {
    const owner = Atomics.load(owners, ownerIndex(slot))
    if (owner === 0) {
      continue
    }
    const view = new DataView(ledger, slot * SLOT_BYTES, SLOT_BYTES)
    entries.push({
      role: readText(view, ROLE),
      threadId: owner,
      sends: view.getFloat64(SENDS, true),
      producedBytes: view.getFloat64(PRODUCED_BYTES, true),
      lastAt: view.getFloat64(LAST_AT, true),
      lastKind: readText(view, LAST_KIND),
      lastItems: view.getFloat64(LAST_ITEMS, true),
      lastBytes: view.getFloat64(LAST_BYTES, true),
      lastDepth: view.getInt32(LAST_DEPTH, true),
      lastTruncated: view.getInt32(LAST_TRUNCATED, true) === 1,
      maxKind: readText(view, MAX_KIND),
      maxBytes: view.getFloat64(MAX_BYTES, true),
      heapUsedMB: Math.round(view.getFloat64(HEAP_USED, true) / 2 ** 20)
    })
  }
  return entries
}

/**
 * The parent frees an exited worker's slot; thread ids are never reused in a process. A worker
 * whose parent was killed first keeps its slot until the process ends (only nested workers).
 */
export function releaseWorkerSendLedgerSlot(owner: number): void {
  const ledger = sharedLedger()
  if (!ledger) {
    return
  }
  const owners = new Int32Array(ledger)
  for (let slot = 0; slot < SLOTS; slot += 1) {
    if (Atomics.load(owners, ownerIndex(slot)) === owner) {
      // Clear while still owned, then publish the slot as free.
      new Uint8Array(ledger, slot * SLOT_BYTES + 4, SLOT_BYTES - 4).fill(0)
      Atomics.compareExchange(owners, ownerIndex(slot), owner, 0)
      return
    }
  }
}
