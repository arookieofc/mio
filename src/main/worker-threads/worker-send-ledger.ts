import { getHeapStatistics } from 'node:v8'
import {
  getEnvironmentData,
  isMainThread,
  parentPort,
  threadId,
  threadName
} from 'node:worker_threads'
import { appendWorkerLargeSend } from './worker-large-send-log'
import {
  describeWorkerMessage,
  isLargeWorkerMessage,
  type WorkerMessageShape
} from './worker-message-shape'
import {
  HEAP_USED,
  LARGE_SEND_LOG_KEY,
  LAST_AT,
  LAST_BYTES,
  LAST_DEPTH,
  LAST_ITEMS,
  LAST_KIND,
  LAST_TRUNCATED,
  MAX_BYTES,
  MAX_KIND,
  ownerIndex,
  PRODUCED_BYTES,
  ROLE,
  SENDS,
  sharedLedger,
  SLOT_BYTES,
  SLOTS,
  TEXT_BYTES
} from './worker-send-ledger-host'
import type { WorkerThreadRole } from './worker-thread-roles'

export {
  ensureWorkerSendLedger,
  readWorkerSendLedger,
  releaseWorkerSendLedgerSlot,
  setWorkerLargeSendLog,
  type WorkerSendLedgerEntry
} from './worker-send-ledger-host'

// Bun's getHeapStatistics walks the heap (~7 ms a call); only the Bun unit-test shards run there.
const UNDER_BUN = process.versions.bun !== undefined

function writeText(view: DataView, offset: number, text: string): void {
  for (let index = 0; index < TEXT_BYTES; index += 1) {
    const code = index < TEXT_BYTES - 1 && index < text.length ? text.charCodeAt(index) : 0
    view.setUint8(offset + index, code > 0x7e || (code < 0x20 && code !== 0) ? 0x3f : code)
  }
}

/** A full ledger records nothing more rather than share or steal a slot. */
function claimSlot(ledger: SharedArrayBuffer, owner: number): number | undefined {
  const owners = new Int32Array(ledger)
  for (let slot = 0; slot < SLOTS; slot += 1) {
    if (Atomics.compareExchange(owners, ownerIndex(slot), 0, owner) === 0) {
      return slot
    }
  }
  return undefined
}

/** Worker side, once at startup. Recording never blocks or fails the post itself. */
export function installWorkerSendLedger(role: WorkerThreadRole): void {
  const port = parentPort
  const ledger = sharedLedger()
  if (isMainThread || !port || !ledger) {
    return
  }
  const slot = claimSlot(ledger, threadId)
  if (slot === undefined) {
    return
  }
  const view = new DataView(ledger, slot * SLOT_BYTES, SLOT_BYTES)
  const sender = spawnedRole(role)
  writeText(view, ROLE, sender)
  const largeSendLog = getEnvironmentData(LARGE_SEND_LOG_KEY)
  const post = port.postMessage
  Object.defineProperty(port, 'postMessage', {
    configurable: true,
    writable: true,
    value: (...args: Parameters<typeof post>): void => {
      try {
        const shape = describeWorkerMessage(args[0])
        recordSend(view, shape)
        if (typeof largeSendLog === 'string' && isLargeWorkerMessage(shape)) {
          logLargeSend(largeSendLog, sender, shape)
        }
      } catch {
        // Diagnostics only.
      }
      post.call(port, ...args)
    }
  })
}

/** A shared entry (the foreign SQLite reader) serves several roles; the spawn's own name is exact. */
function spawnedRole(entryRole: WorkerThreadRole): string {
  return typeof threadName === 'string' && threadName.startsWith('mio') ? threadName : entryRole
}

function recordSend(view: DataView, shape: WorkerMessageShape): void {
  view.setFloat64(SENDS, view.getFloat64(SENDS, true) + 1, true)
  view.setFloat64(LAST_AT, Date.now(), true)
  view.setFloat64(LAST_BYTES, shape.bytes, true)
  view.setFloat64(PRODUCED_BYTES, view.getFloat64(PRODUCED_BYTES, true) + shape.bytes, true)
  view.setFloat64(LAST_ITEMS, shape.items, true)
  view.setInt32(LAST_DEPTH, shape.depth, true)
  view.setInt32(LAST_TRUNCATED, shape.truncated ? 1 : 0, true)
  writeText(view, LAST_KIND, shape.kind)
  if (shape.bytes > view.getFloat64(MAX_BYTES, true)) {
    view.setFloat64(MAX_BYTES, shape.bytes, true)
    writeText(view, MAX_KIND, shape.kind)
  }
  if (!UNDER_BUN) {
    view.setFloat64(HEAP_USED, getHeapStatistics().used_heap_size, true)
  }
}

function logLargeSend(path: string, role: string, shape: WorkerMessageShape): void {
  appendWorkerLargeSend(path, {
    at: new Date().toISOString(),
    pid: process.pid,
    role,
    threadId,
    ...shape,
    heapUsedMB: Math.round(getHeapStatistics().used_heap_size / 2 ** 20)
  })
}
