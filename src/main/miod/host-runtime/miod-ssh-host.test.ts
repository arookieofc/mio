import { generateKeyPairSync } from 'node:crypto'
import { mkdtempSync } from 'node:fs'
import { connect as netConnect, createServer as createNetServer } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { Server, type ExecInfo } from 'ssh2'
import { afterEach, describe, expect, it } from 'vitest'
import { DEFAULT_LOCAL_MIO_PROFILE_ID } from '../../../shared/mio-profiles/mio-profiles'
import { removeTreeSync } from '../../../shared/file-write/windows-transient-lock-removal'
import type { BackendServiceCleanup } from '../../backend/service-composition'
import { Store } from '../../persistence/loading-store/store'
import { prepareProfileStateStore } from '../../persistence/profile-state/startup/profile-state-store-factory'
import { MioRuntimeService } from '../../runtime/mio-runtime'
import { OWNER_RPC_CALLER_SCOPE } from '../../runtime/rpc/callers/rpc-caller-scope'
import { RpcDispatcher } from '../../runtime/rpc/dispatcher'
import { SSH_METHODS } from '../../runtime/rpc/methods/ssh/ssh'
import { withSidecarSnapshotQueue } from '../../filesystem/sidecar-snapshot-file'
import {
  getSshHostKeyStoreFile,
  initSshHostKeyStoreFile
} from '../../ssh/host-keys/ssh-host-key-store'
import { SshTargetManagementUnservedError } from '../../ssh/targets/ssh-target-registry'
import { startMiodSshHost } from './miod-ssh-host'

const TEST_USER = 'mio-ssh-test'
const TEST_PASS = 'loopback-secret-pass'

async function startLoopbackSshServer(cleanups: (() => Promise<void>)[]): Promise<number> {
  const { privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048 })
  const server = new Server(
    { hostKeys: [privateKey.export({ type: 'pkcs1', format: 'pem' })] },
    (client) => {
      client.on('authentication', (ctx) => {
        if (ctx.method === 'password' && ctx.username === TEST_USER && ctx.password === TEST_PASS) {
          ctx.accept()
          return
        }
        ctx.reject(['password'])
      })
      client.on('ready', () => {
        client.on('session', (accept) => {
          const session = accept()
          session.on('exec', (acceptChannel, reject, info: ExecInfo) => {
            if (/uname/.test(info.command)) {
              const stream = acceptChannel()
              stream.stdout.write('Linux\n')
              stream.exit(0)
              stream.end()
              return
            }
            reject()
          })
        })
        client.on('tcpip', (accept, reject, info) => {
          const upstream = netConnect(info.destPort, info.destIP)
          upstream.once('connect', () => {
            const channel = accept()
            upstream.pipe(channel).pipe(upstream)
            channel.on('close', () => upstream.destroy())
            upstream.on('close', () => channel.close())
          })
          upstream.once('error', () => {
            reject()
          })
        })
      })
      client.on('error', () => {
        // Ignore client-initiated socket resets during teardown tests.
      })
    }
  )
  await new Promise<void>((resolve, reject) => {
    server.once('error', reject)
    server.listen(0, '127.0.0.1', () => {
      server.off('error', reject)
      resolve()
    })
  })
  cleanups.push(
    () =>
      new Promise<void>((resolve) => {
        server.close(() => resolve())
      })
  )
  const address = server.address()
  if (!address || typeof address === 'string') {
    throw new Error('Expected TCP address for loopback SSH server')
  }
  return address.port
}

function createTestHost(cleanups: (() => Promise<void>)[]): {
  store: Store
  runtime: MioRuntimeService
  dispatcher: RpcDispatcher
  runHostCleanups: () => Promise<void>
} {
  const root = mkdtempSync(join(tmpdir(), 'mio-ssh-host-'))
  const profileDir = join(root, 'profiles', DEFAULT_LOCAL_MIO_PROFILE_ID)
  const dataFile = join(profileDir, 'mio-data.json')
  const databaseFile = join(profileDir, 'profile-state.db')
  const { initialState } = prepareProfileStateStore({
    userDataPath: root,
    dataFile,
    databaseFile,
    profileId: DEFAULT_LOCAL_MIO_PROFILE_ID,
    initializeHomeWorkspace: false
  })
  initialState.authority.scheduleBackup = () => {}
  initSshHostKeyStoreFile(dataFile)

  const store = new Store({
    dataFile,
    initializeHomeWorkspace: false,
    profileStateAuthority: initialState.authority,
    initialAuthorityState: initialState
  })
  const runtime = new MioRuntimeService()
  const hostCleanups: BackendServiceCleanup[] = []
  let hostCleaned = false
  const runHostCleanups = async (): Promise<void> => {
    if (hostCleaned) {
      return
    }
    hostCleaned = true
    for (const cleanup of hostCleanups.splice(0).toReversed()) {
      await cleanup({ failed: false })
    }
  }

  cleanups.push(async () => {
    await runHostCleanups()
    await withSidecarSnapshotQueue(getSshHostKeyStoreFile(dataFile), async () => {})
    try {
      await store.freezeWritesAsync()
    } finally {
      initialState.authority.close?.()
      removeTreeSync(root)
    }
  })

  startMiodSshHost({
    runtime,
    store,
    registerCleanup: (cleanup) => {
      hostCleanups.push(cleanup)
    }
  })

  const dispatcher = new RpcDispatcher({
    runtime,
    methods: SSH_METHODS,
    callerScope: OWNER_RPC_CALLER_SCOPE
  })
  return { store, runtime, dispatcher, runHostCleanups }
}

function dispatchRpc(
  dispatcher: RpcDispatcher,
  method: string,
  params?: unknown
): Promise<unknown> {
  return dispatcher.dispatch({
    id: `req-${Date.now()}-${Math.random()}`,
    authToken: 'tok',
    method,
    params
  })
}

function extractAddedTargetId(response: unknown): string {
  if (
    typeof response === 'object' &&
    response !== null &&
    'result' in response &&
    typeof response.result === 'object' &&
    response.result !== null &&
    'target' in response.result &&
    typeof response.result.target === 'object' &&
    response.result.target !== null &&
    'id' in response.result.target &&
    typeof response.result.target.id === 'string'
  ) {
    return response.result.target.id
  }
  throw new Error('Expected ssh.addTarget result to include target.id')
}

type RecordedClientEvent = Parameters<Parameters<MioRuntimeService['onClientEvent']>[0]>[0]

describe('startMiodSshHost', () => {
  const cleanups: (() => Promise<void>)[] = []

  afterEach(async () => {
    while (cleanups.length > 0) {
      const cleanup = cleanups.pop()
      if (cleanup) {
        await cleanup()
      }
    }
  })

  it('wires addTarget, credential-bridged testConnection, connect, disconnect, removeTarget, and cleanup reset', async () => {
    const port = await startLoopbackSshServer(cleanups)
    const { store, runtime, dispatcher, runHostCleanups } = createTestHost(cleanups)

    const clientEvents: RecordedClientEvent[] = []
    const unsubscribe = runtime.onClientEvent((event) => {
      clientEvents.push(event)
      if (event.type === 'sshCredentialRequest') {
        void dispatchRpc(dispatcher, 'ssh.submitCredential', {
          requestId: event.requestId,
          value: TEST_PASS
        })
      }
    })
    cleanups.push(async () => unsubscribe())

    const added = await dispatchRpc(dispatcher, 'ssh.addTarget', {
      target: {
        label: 'Loopback SSH',
        host: '127.0.0.1',
        port,
        username: TEST_USER
      }
    })
    expect(added).toMatchObject({
      ok: true,
      result: {
        target: {
          label: 'Loopback SSH',
          host: '127.0.0.1',
          port,
          username: TEST_USER
        }
      }
    })
    const targetId = extractAddedTargetId(added)
    expect(store.getSshTargets().some((t) => t.id === targetId)).toBe(true)

    const listed = await dispatchRpc(dispatcher, 'ssh.listEditableTargets')
    expect(listed).toMatchObject({
      ok: true,
      result: {
        targets: [
          {
            id: targetId,
            label: 'Loopback SSH',
            host: '127.0.0.1',
            port,
            username: TEST_USER
          }
        ]
      }
    })

    const tested = await dispatchRpc(dispatcher, 'ssh.testConnection', { targetId })
    expect(tested).toMatchObject({
      ok: true,
      result: {
        success: true,
        state: null
      }
    })
    expect(clientEvents.some((e) => e.type === 'sshCredentialRequest')).toBe(true)

    const connected = await dispatchRpc(dispatcher, 'ssh.connect', { targetId })
    expect(connected).toMatchObject({
      ok: true,
      result: {
        state: { targetId, status: 'connected' }
      }
    })
    const sshStatuses = clientEvents.flatMap((e) =>
      e.type === 'sshStateChanged' && e.targetId === targetId ? [e.state.status] : []
    )
    expect(sshStatuses).toContain('connecting')
    expect(sshStatuses).toContain('connected')

    const disconnected = await dispatchRpc(dispatcher, 'ssh.disconnect', { targetId })
    expect(disconnected).toMatchObject({ ok: true, result: { disconnected: true } })
    expect(
      clientEvents.some(
        (e) =>
          e.type === 'sshStateChanged' &&
          e.targetId === targetId &&
          e.state.status === 'disconnected'
      )
    ).toBe(true)

    // Automatic connect must remain blocked after explicit disconnect; manual connect clears it.
    const autoConnect = await dispatchRpc(dispatcher, 'ssh.connect', {
      targetId,
      automatic: true
    })
    expect(autoConnect).toMatchObject({ ok: false })

    const manualReconnect = await dispatchRpc(dispatcher, 'ssh.connect', {
      targetId,
      automatic: false
    })
    expect(manualReconnect).toMatchObject({
      ok: true,
      result: {
        state: { targetId, status: 'connected' }
      }
    })

    const removed = await dispatchRpc(dispatcher, 'ssh.removeTarget', { targetId })
    expect(removed).toMatchObject({ ok: true, result: { removed: true } })
    expect(store.getSshTargets().some((t) => t.id === targetId)).toBe(false)
    expect(clientEvents.some((e) => e.type === 'sshTargetRemoved' && e.targetId === targetId)).toBe(
      true
    )

    await runHostCleanups()
    const afterCleanup = await dispatchRpc(dispatcher, 'ssh.addTarget', {
      target: {
        label: 'After Cleanup',
        host: '127.0.0.1',
        port,
        username: TEST_USER
      }
    })
    expect(afterCleanup).toMatchObject({
      ok: false,
      error: { message: new SshTargetManagementUnservedError().message }
    })
  })

  it('forwards TCP traffic over ssh2, persists, updates, removes, and cleans up', async () => {
    const echoServer = createNetServer((socket) => {
      socket.pipe(socket)
    })
    await new Promise<void>((resolve, reject) => {
      echoServer.once('error', reject)
      echoServer.listen(0, '127.0.0.1', () => {
        echoServer.off('error', reject)
        resolve()
      })
    })
    cleanups.push(() => new Promise<void>((resolve) => echoServer.close(() => resolve())))
    const echoAddr = echoServer.address()
    if (!echoAddr || typeof echoAddr === 'string') {
      throw new Error('Expected TCP address for echo server')
    }

    const sshPort = await startLoopbackSshServer(cleanups)
    const { store, runtime, dispatcher, runHostCleanups } = createTestHost(cleanups)
    const clientEvents: RecordedClientEvent[] = []
    const unsubscribe = runtime.onClientEvent((event) => {
      clientEvents.push(event)
      if (event.type === 'sshCredentialRequest') {
        void dispatchRpc(dispatcher, 'ssh.submitCredential', {
          requestId: event.requestId,
          value: TEST_PASS
        })
      }
    })
    cleanups.push(async () => {
      unsubscribe()
    })

    const addedTarget = await dispatchRpc(dispatcher, 'ssh.addTarget', {
      target: {
        label: 'Loopback Forward SSH',
        host: '127.0.0.1',
        port: sshPort,
        username: TEST_USER
      }
    })
    const targetId = extractAddedTargetId(addedTarget)
    await dispatchRpc(dispatcher, 'ssh.connect', { targetId })

    const sendEcho = async (localPort: number, payload: string): Promise<string> =>
      new Promise((resolve, reject) => {
        const client = netConnect(localPort, '127.0.0.1', () => {
          client.write(payload)
        })
        client.once('data', (chunk) => {
          const text = chunk.toString('utf8')
          client.destroy()
          resolve(text)
        })
        client.once('error', reject)
      })

    const parseForwardResponse = (
      response: unknown
    ): { id: string; localPort: number; label?: string } => {
      if (
        typeof response === 'object' &&
        response !== null &&
        'ok' in response &&
        response.ok === true &&
        'result' in response &&
        typeof response.result === 'object' &&
        response.result !== null &&
        'id' in response.result &&
        typeof response.result.id === 'string' &&
        'localPort' in response.result &&
        typeof response.result.localPort === 'number'
      ) {
        const label =
          'label' in response.result && typeof response.result.label === 'string'
            ? response.result.label
            : undefined
        return { id: response.result.id, localPort: response.result.localPort, label }
      }
      throw new Error('Expected port forward RPC response')
    }

    const forwardResp = parseForwardResponse(
      await dispatchRpc(dispatcher, 'ssh.addPortForward', {
        targetId,
        localPort: 0,
        remoteHost: '127.0.0.1',
        remotePort: echoAddr.port,
        label: 'Echo'
      })
    )
    const forwardId = forwardResp.id
    const forwardedPort = forwardResp.localPort
    expect(forwardedPort).toBeGreaterThan(0)
    expect(await sendEcho(forwardedPort, 'ping-ssh-forward\n')).toBe('ping-ssh-forward\n')

    const listed = await dispatchRpc(dispatcher, 'ssh.listPortForwards', { targetId })
    expect(listed).toMatchObject({
      ok: true,
      result: [{ id: forwardId, connectionId: targetId, localPort: forwardedPort }]
    })
    expect(store.getSshTarget(targetId)?.portForwards).toEqual([
      {
        localPort: forwardedPort,
        remoteHost: '127.0.0.1',
        remotePort: echoAddr.port,
        label: 'Echo'
      }
    ])
    expect(
      clientEvents.some((e) => e.type === 'sshPortForwardsChanged' && e.targetId === targetId)
    ).toBe(true)

    const updatedResp = parseForwardResponse(
      await dispatchRpc(dispatcher, 'ssh.updatePortForward', {
        id: forwardId,
        targetId,
        localPort: 0,
        remoteHost: '127.0.0.1',
        remotePort: echoAddr.port,
        label: 'Echo Updated'
      })
    )
    expect(updatedResp.label).toBe('Echo Updated')
    expect(await sendEcho(updatedResp.localPort, 'pong-ssh-forward\n')).toBe('pong-ssh-forward\n')

    const removed = await dispatchRpc(dispatcher, 'ssh.removePortForward', { id: forwardId })
    expect(removed).toMatchObject({ ok: true })
    expect(store.getSshTarget(targetId)?.portForwards).toBeUndefined()
    expect(await dispatchRpc(dispatcher, 'ssh.listPortForwards', { targetId })).toMatchObject({
      ok: true,
      result: []
    })

    await runHostCleanups()
  })
})
