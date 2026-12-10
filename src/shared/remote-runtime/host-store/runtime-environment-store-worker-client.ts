import {
  admitEnvironmentStoreOperation,
  environmentStoreRunsInline,
  sealEnvironmentStorePlacement
} from './runtime-environment-store-execution'
export { useInlineEnvironmentStoreForCli } from './runtime-environment-store-execution'
import { captureEnvironmentStoreRead } from './runtime-environment-store-read-observation'
import type { Worker } from 'node:worker_threads'
import type { runEnvironmentStoreBatch } from './runtime-environment-store-batch'
import {
  currentWorkerEntryLayout,
  resolveWorkerThreadEntryPath
} from '../../../main/worker-threads/worker-thread-entry-path'
import { spawnWorkerThread } from '../../../main/worker-threads/worker-thread-spawn'
import { isWslHostsServing } from '../wsl-hosts/wsl-host-internal-gate'
import { reportSecurePathHardening } from '../../secure-storage/secure-path-hardening-report'
import { warnUnreadableEnvironmentState } from './runtime-environment-store-records'
import { deserializeEnvironmentStoreError } from './runtime-environment-store-worker-errors'
import type {
  EnvironmentStoreCommand,
  EnvironmentStoreMessage,
  EnvironmentStoreOperations,
  EnvironmentStoreSuccess
} from './runtime-environment-store-worker-protocol'
import {
  ENVIRONMENT_STORE_READ_OPERATIONS as readers,
  clearEnvironmentListCache,
  isCacheableEnvironmentStoreRead,
  runCachedEnvironmentStoreRead
} from './runtime-environment-store-list-cache'

type Pending = {
  command: EnvironmentStoreCommand
  servingWsl: boolean
  observe?: (generation: number) => void
  resolve: (value: EnvironmentStoreSuccess) => void
  reject: (error: Error) => void
}
type Owner = { worker?: Worker; writes: number; active?: { id: number; pending: Pending[] } }
const IDLE_TEARDOWN_MS = 30_000
const queue: Pending[] = []
let owner: Owner | undefined
let sequence = 0
let writes = 0
let retiring: Promise<void> | undefined
let idleTimer: ReturnType<typeof setTimeout> | undefined
let scheduled = false
let closing: Promise<void> | undefined
let finishClose: (() => void) | undefined
let runInline: typeof runEnvironmentStoreBatch | undefined

function clearIdleTimer(): void {
  clearTimeout(idleTimer)
  idleTimer = undefined
}

function retireIdleWorker(): void {
  idleTimer = undefined
  const current = owner
  if (!current?.worker || current.active || queue.length > 0 || finishClose || retiring) {
    return
  }
  owner = undefined
  retiring = current.worker.terminate().then(
    () => undefined,
    () => undefined
  )
  void retiring.then(() => {
    retiring = undefined
    dispatch()
  })
}

function scheduleIdleTeardown(): void {
  if (
    idleTimer !== undefined ||
    !owner?.worker ||
    owner.active ||
    queue.length > 0 ||
    finishClose ||
    retiring
  ) {
    return
  }
  idleTimer = setTimeout(retireIdleWorker, IDLE_TEARDOWN_MS)
  idleTimer.unref?.()
}

export function environmentStoreWriteCount(): number {
  return writes
}

function fail(current: Owner, error: Error): void {
  if (owner !== current) {
    return
  }
  clearIdleTimer()
  clearEnvironmentListCache()
  owner = undefined
  writes++
  for (const item of [...(current.active?.pending ?? []), ...queue.splice(0)]) {
    item.reject(error)
  }
  current.active = undefined
  retiring = (current.worker?.terminate() ?? Promise.resolve()).then(
    () => {},
    () => {}
  )
  void retiring.then(() => {
    retiring = undefined
    dispatch()
  })
}

function receive(current: Owner, message: EnvironmentStoreMessage): void {
  if (owner !== current) {
    return
  }
  if (message.kind === 'hardening') {
    const entry = message.entry
    reportSecurePathHardening(entry.targetPath, entry.stage, entry.detail)
    return
  }
  if (message.kind === 'warning') {
    warnUnreadableEnvironmentState(message.message)
    return
  }
  const active = current.active
  if (!active || active.id !== message.id || active.pending.length !== message.results.length) {
    fail(current, new Error('Invalid environment store worker response'))
    return
  }
  if (message.writes !== current.writes) {
    clearEnvironmentListCache()
  }
  writes += message.writes - current.writes
  current.writes = message.writes
  current.active = undefined
  message.results.forEach((result, i) => {
    const item = active.pending[i]!
    if (result.ok) {
      if (readers.has(item.command.operation)) {
        item.observe?.(writes)
      }
      item.resolve(result.result)
    } else {
      item.reject(deserializeEnvironmentStoreError(result.error))
    }
  })
  dispatch()
}

function dispatch(): void {
  scheduled = false
  if (owner?.active || retiring) {
    return
  }
  if (queue.length === 0) {
    owner?.worker?.unref()
    if (finishClose) {
      clearIdleTimer()
      const current = owner
      owner = undefined
      if (current?.worker) {
        void current.worker.terminate().then(
          () => finishClose?.(),
          () => finishClose?.()
        )
      } else {
        finishClose()
      }
    } else {
      scheduleIdleTeardown()
    }
    return
  }
  clearIdleTimer()
  try {
    if (!owner) {
      const worker = environmentStoreRunsInline()
        ? undefined
        : spawnWorkerThread(
            resolveWorkerThreadEntryPath(
              currentWorkerEntryLayout(__dirname),
              'runtime-environment-store-worker-entry.js'
            ),
            { name: 'mio-environment-store', execArgv: [] }
          )
      const current: Owner = { worker, writes: 0 }
      owner = current
      worker?.on('message', (message: EnvironmentStoreMessage) => receive(current, message))
      worker?.once('error', (error) => fail(current, error))
      worker?.once('exit', (code) =>
        fail(current, new Error(`Environment store worker exited (${code})`))
      )
    }
    const current = owner
    const first = queue.shift()!
    const pending = [first]
    if (readers.has(first.command.operation)) {
      while (
        pending.length < 64 &&
        queue[0] &&
        readers.has(queue[0].command.operation) &&
        queue[0].servingWsl === first.servingWsl
      ) {
        pending.push(queue.shift()!)
      }
    }
    current.active = { id: ++sequence, pending }
    current.worker?.ref()
    const request = {
      id: sequence,
      servingWsl: first.servingWsl,
      commands: pending.map((item) => item.command)
    }
    if (current.worker) {
      current.worker.postMessage(request)
    } else {
      const ready = runInline
        ? Promise.resolve(runInline)
        : import('./runtime-environment-store-batch.js').then(
            (module) => (runInline = module.runEnvironmentStoreBatch)
          )
      void ready
        .then((run) => receive(current, structuredClone(run(request))))
        .catch((error) => fail(current, error instanceof Error ? error : new Error(String(error))))
    }
  } catch (error) {
    if (owner) {
      fail(owner, error instanceof Error ? error : new Error(String(error)))
    } else {
      for (const item of queue.splice(0)) {
        item.reject(error instanceof Error ? error : new Error(String(error)))
      }
      finishClose?.()
    }
  }
}

function enqueueEnvironmentStoreCommand(
  command: EnvironmentStoreCommand,
  servingWsl: boolean,
  observe: ((generation: number) => void) | undefined
): Promise<EnvironmentStoreSuccess> {
  if (closing) {
    return Promise.reject(new Error('Environment store is closing'))
  }
  const result = new Promise<EnvironmentStoreSuccess>((resolve, reject) =>
    queue.push({
      command: structuredClone(command),
      servingWsl,
      observe,
      resolve,
      reject
    })
  )
  if (!scheduled && !owner?.active) {
    scheduled = true
    setImmediate(dispatch)
  }
  return result
}

export function submitEnvironmentStoreCommand<
  Operation extends keyof EnvironmentStoreOperations
>(command: {
  operation: Operation
  args: Parameters<EnvironmentStoreOperations[Operation]>
}): Promise<EnvironmentStoreSuccess> {
  // oxlint-disable-next-line typescript/consistent-type-assertions -- SAFETY: the generic operation and argument tuple are constructed together by the typed facade.
  const queuedCommand = command as EnvironmentStoreCommand
  if (closing) {
    return Promise.reject(new Error('Environment store is closing'))
  }
  admitEnvironmentStoreOperation(closeEnvironmentStore)
  const servingWsl = isWslHostsServing(process.env)
  const observe = captureEnvironmentStoreRead()
  if (!readers.has(queuedCommand.operation)) {
    clearEnvironmentListCache()
    return enqueueEnvironmentStoreCommand(queuedCommand, servingWsl, observe)
  }
  if (
    isCacheableEnvironmentStoreRead(queuedCommand) &&
    queue.length === 0 &&
    !owner?.active &&
    !retiring
  ) {
    return runCachedEnvironmentStoreRead({
      command: queuedCommand,
      servingWsl,
      observe,
      readWrites: () => writes,
      isClosing: () => Boolean(closing),
      isIdle: () => queue.length === 0 && !owner?.active && !retiring,
      enqueue: () => enqueueEnvironmentStoreCommand(queuedCommand, servingWsl, observe)
    })
  }
  return enqueueEnvironmentStoreCommand(queuedCommand, servingWsl, observe)
}

export function closeEnvironmentStore(): Promise<void> {
  sealEnvironmentStorePlacement()
  if (!closing) {
    closing = new Promise<void>((resolve) => {
      finishClose = resolve
    })
    dispatch()
  }
  return closing
}
