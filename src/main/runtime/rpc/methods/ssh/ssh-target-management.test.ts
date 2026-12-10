import { beforeEach, describe, expect, it, vi } from 'vitest'
import { RpcDispatcher } from '../../dispatcher'
import type { RpcRequest } from '../../core'
import type { RpcCallerScope } from '../../callers/rpc-caller-scope'
import { MioRuntimeService } from '../../../mio-runtime'
import { SSH_EDITABLE_TARGET_FIELDS } from '../../../../../shared/remote-runtime/ssh/ssh-target-management'
import { SSH_METHODS } from './ssh'

const mocks = vi.hoisted(() => ({
  getRegisteredSshState: vi.fn(),
  listRegisteredSshTargets: vi.fn(),
  mutations: { add: vi.fn(), update: vi.fn(), remove: vi.fn() },
  getSshConnectionManager: vi.fn(),
  browseSshDirectory: vi.fn(),
  getSshTargetRegistryStore: vi.fn(),
  resolveWithSshG: vi.fn(),
  listSshConfigHostsForPicker: vi.fn()
}))

vi.mock('../../../../ssh/targets/ssh-target-registry', () => ({
  connectRegisteredSshTarget: vi.fn(),
  disconnectRegisteredSshTarget: vi.fn(),
  getRegisteredSshState: mocks.getRegisteredSshState,
  getSshTargetRegistryStore: mocks.getSshTargetRegistryStore,
  getRegisteredSshTargetMutations: () => mocks.mutations,
  getSshConnectionManager: mocks.getSshConnectionManager,
  listRegisteredRemovedSshTargetLabels: vi.fn(() => ({})),
  listRegisteredSshTargets: mocks.listRegisteredSshTargets
}))

vi.mock('../../../../ssh/filesystem/ssh-remote-directory-browse', () => ({
  browseSshDirectory: mocks.browseSshDirectory
}))

vi.mock('../../../../ssh/config/ssh-g-config-resolution', () => ({
  resolveWithSshG: mocks.resolveWithSshG
}))

vi.mock('../../../../ssh/config/ssh-config-host-listing', () => ({
  listSshConfigHostsForPicker: mocks.listSshConfigHostsForPicker
}))

vi.mock('../../../../ssh/ssh-runtime-credential-bridge', () => ({
  submitSshRuntimeCredential: vi.fn(() => true)
}))

const SECRET_PASSWORD = 'hunter2-password'
const SECRET_PASSPHRASE = 'key-passphrase-value'

// A stored row carrying keys no paired client may see: secrets (as a malformed or future profile
// might hold) and main-owned fields.
const storedTarget = {
  id: 'ssh-1',
  label: 'Dev box',
  host: 'dev.internal',
  port: 2222,
  username: 'me',
  identityFile: '~/.ssh/id_ed25519',
  jumpHost: 'bastion',
  source: 'manual',
  generation: 4,
  password: SECRET_PASSWORD,
  passphrase: SECRET_PASSPHRASE,
  lastRequiredPassphrase: true,
  remoteRuntimeResolution: { rung: 'A' },
  owner: undefined
}

const runtime = new MioRuntimeService()

function dispatch(method: string, params?: unknown, callerScope?: RpcCallerScope) {
  const dispatcher = new RpcDispatcher({ runtime, methods: SSH_METHODS, callerScope })
  const request: RpcRequest = { id: 'req-1', authToken: 'tok', method, params }
  return dispatcher.dispatch(request)
}

function expectNoSecrets(value: unknown): void {
  const serialized = JSON.stringify(value)
  expect(serialized).not.toContain(SECRET_PASSWORD)
  expect(serialized).not.toContain(SECRET_PASSPHRASE)
  expect(serialized).not.toContain('lastRequiredPassphrase')
  expect(serialized).not.toContain('remoteRuntimeResolution')
}

function listedTargetKeys(response: unknown): string[] {
  const parsed: unknown = JSON.parse(JSON.stringify(response))
  if (typeof parsed !== 'object' || parsed === null || !('result' in parsed)) {
    return []
  }
  const { result } = parsed
  if (typeof result !== 'object' || result === null || !('targets' in result)) {
    return []
  }
  const [first] = Array.isArray(result.targets) ? result.targets : []
  return typeof first === 'object' && first !== null ? Object.keys(first) : []
}

const ALLOWED_VIEW_KEYS = new Set<string>([
  ...SSH_EDITABLE_TARGET_FIELDS,
  'id',
  'generation',
  'connected',
  'connectionStatus',
  'remotePlatform',
  'source',
  'managedServer'
])

describe('server SSH target management RPC', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    mocks.getRegisteredSshState.mockReturnValue({ status: 'connected' })
  })

  it('lists editable fields only; secrets and main-owned fields never leave the server', async () => {
    mocks.listRegisteredSshTargets.mockReturnValue([storedTarget])

    const response = await dispatch('ssh.listEditableTargets')

    expect(response).toMatchObject({
      ok: true,
      result: {
        targets: [
          {
            id: 'ssh-1',
            label: 'Dev box',
            host: 'dev.internal',
            port: 2222,
            username: 'me',
            identityFile: '~/.ssh/id_ed25519',
            jumpHost: 'bastion',
            generation: 4,
            connected: true,
            connectionStatus: 'connected',
            source: 'manual'
          }
        ]
      }
    })
    expectNoSecrets(response)
    expect(listedTargetKeys(response).filter((key) => !ALLOWED_VIEW_KEYS.has(key))).toEqual([])
  })

  it('imports config through the store and returns editable targets only', async () => {
    const importFromSshConfig = vi.fn(async () => ({
      targets: [storedTarget],
      repoReadoptions: [{ oldTargetId: 'old-1', newTargetId: 'ssh-1', repoIds: ['r1'] }]
    }))
    mocks.getSshTargetRegistryStore.mockReturnValue({ importFromSshConfig })

    const response = await dispatch('ssh.importConfig', { reAdopt: true })

    expect(importFromSshConfig).toHaveBeenCalledWith({ reAdopt: true })
    expect(response).toMatchObject({
      ok: true,
      result: {
        targets: [{ id: 'ssh-1', label: 'Dev box' }],
        repoReadoptions: [{ oldTargetId: 'old-1', newTargetId: 'ssh-1', repoIds: ['r1'] }]
      }
    })
    expectNoSecrets(response)
    expect(listedTargetKeys(response).filter((key) => !ALLOWED_VIEW_KEYS.has(key))).toEqual([])
  })

  it('forwards picker listing args to the store-backed listing', async () => {
    mocks.getSshTargetRegistryStore.mockReturnValue({})
    mocks.listSshConfigHostsForPicker.mockResolvedValue({
      hosts: [],
      totalHostCount: 0,
      newHostCount: 0,
      matchCount: 0,
      hasMore: false
    })

    const response = await dispatch('ssh.listConfigHosts', { query: 'dev', refresh: true })

    expect(mocks.listSshConfigHostsForPicker).toHaveBeenCalledWith(expect.anything(), {
      query: 'dev',
      refresh: true
    })
    expect(response).toMatchObject({ ok: true, result: { totalHostCount: 0 } })
  })

  it('resolves a config host through ssh -G', async () => {
    mocks.getSshTargetRegistryStore.mockReturnValue({})
    mocks.resolveWithSshG.mockResolvedValue({
      hostname: 'dev.internal',
      user: 'me',
      port: 2222,
      identityFile: ['/home/me/.ssh/id_ed25519'],
      identityAgent: '/tmp/agent.sock',
      identitiesOnly: true,
      forwardAgent: false,
      proxyUseFdpass: false,
      proxyJump: 'bastion'
    })

    const response = await dispatch('ssh.resolveConfigHost', { alias: 'devbox' })

    expect(mocks.resolveWithSshG).toHaveBeenCalledWith('devbox')
    expect(response).toMatchObject({
      ok: true,
      result: {
        resolution: {
          alias: 'devbox',
          hostname: 'dev.internal',
          port: 2222,
          username: 'me',
          identityFiles: ['/home/me/.ssh/id_ed25519'],
          identityAgent: '/tmp/agent.sock',
          identitiesOnly: true,
          forwardAgent: false,
          proxyUseFdpass: false,
          jumpHost: 'bastion'
        }
      }
    })
  })

  it('reports null resolution when ssh -G cannot answer', async () => {
    mocks.getSshTargetRegistryStore.mockReturnValue({})
    mocks.resolveWithSshG.mockResolvedValue(null)

    const response = await dispatch('ssh.resolveConfigHost', { alias: 'gone' })

    expect(response).toMatchObject({ ok: true, result: { resolution: null } })
  })

  it('probes a connection test, then closes it with the sign-in retained', async () => {
    const conn = { marker: 'conn' }
    const manager = {
      connect: vi.fn(async () => conn),
      disconnectConnection: vi.fn(async () => {}),
      getState: vi.fn(() => null)
    }
    mocks.getSshConnectionManager.mockReturnValue(manager)
    mocks.listRegisteredSshTargets.mockReturnValue([storedTarget])

    const response = await dispatch('ssh.testConnection', { targetId: 'ssh-1' })

    expect(manager.connect).toHaveBeenCalledWith(storedTarget, { probe: true })
    expect(manager.disconnectConnection).toHaveBeenCalledWith('ssh-1', conn, { quiet: true })
    expect(response).toMatchObject({ ok: true, result: { success: true } })
  })

  it('returns the failure reason when a connection test cannot connect', async () => {
    const manager = {
      connect: vi.fn(async () => {
        throw new Error('SSH authentication failed')
      }),
      disconnectConnection: vi.fn(),
      getState: vi.fn(() => null)
    }
    mocks.getSshConnectionManager.mockReturnValue(manager)
    mocks.listRegisteredSshTargets.mockReturnValue([storedTarget])

    const response = await dispatch('ssh.testConnection', { targetId: 'ssh-1' })

    expect(response).toMatchObject({
      ok: true,
      result: { success: false, error: 'SSH authentication failed' }
    })
    expect(manager.disconnectConnection).not.toHaveBeenCalled()
  })

  it('refuses a connection test for an unknown target', async () => {
    mocks.getSshConnectionManager.mockReturnValue({})
    mocks.listRegisteredSshTargets.mockReturnValue([])

    const response = await dispatch('ssh.testConnection', { targetId: 'missing' })

    expect(response).toMatchObject({ ok: false })
  })

  it('forwards submitted credentials to the runtime credential bridge', async () => {
    const response = await dispatch('ssh.submitCredential', {
      requestId: 'req-42',
      value: 'hunter2'
    })

    expect(response).toMatchObject({ ok: true, result: { accepted: true } })
  })

  it('announces target removal to paired clients', async () => {
    const notifySshTargetRemoved = vi.spyOn(runtime, 'notifySshTargetRemoved')
    mocks.mutations.remove.mockResolvedValue(undefined)

    const response = await dispatch('ssh.removeTarget', { targetId: 'ssh-1' })

    expect(mocks.mutations.remove).toHaveBeenCalledWith('ssh-1')
    expect(notifySshTargetRemoved).toHaveBeenCalledWith('ssh-1')
    expect(response).toMatchObject({ ok: true, result: { removed: true } })
    notifySshTargetRemoved.mockRestore()
  })
})
