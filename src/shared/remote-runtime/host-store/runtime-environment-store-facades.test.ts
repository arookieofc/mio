import { beforeEach, describe, expect, it, vi } from 'vitest'
import { createEnvironmentFromPairingOffer } from '../host-catalog/runtime-environments'
import * as store from './runtime-environment-store'
import * as managed from './runtime-environment-managed-miod-store'
import * as ssh from './runtime-environment-ssh-access-store'
import * as wsl from './runtime-environment-wsl-host-store'
import * as registry from './runtime-environment-registry'
import { refreshEnvironmentFromResumePairingCode } from './runtime-environment-resume-pairing'
import type { EnvironmentStoreCommand } from './runtime-environment-store-worker-protocol'

const { submit } = vi.hoisted(() => ({ submit: vi.fn() }))
vi.mock('./runtime-environment-store-worker-client', () => ({
  submitEnvironmentStoreCommand: submit
}))

const operations = { ...store, ...managed, ...ssh, ...wsl, ...registry }
const operationNames = [
  'listEnvironments',
  'addEnvironmentFromPairingCode',
  'addOrUpdateEnvironmentFromPairingCode',
  'parseRemotePairingCode',
  'removeEnvironment',
  'updateEnvironmentFromPairingCode',
  'replaceEnvironmentPairing',
  'resolveEnvironment',
  'resolveEnvironmentPairingOffer',
  'markEnvironmentUsed',
  'addManagedMiodEnvironment',
  'removeManagedMiodEnvironment',
  'refreshManagedMiodPairing',
  'moveManagedMiodLocalPort',
  'recordManagedMiodMigration',
  'prepareRuntimeEnvironmentSshAccessLink',
  'linkVerifiedRuntimeEnvironmentSshAccess',
  'prepareRuntimeEnvironmentSshAccessUnlink',
  'completeRuntimeEnvironmentSshAccessUnlink',
  'cancelRuntimeEnvironmentSshAccessLink',
  'findWslHostDeployment',
  'addWslHostEnvironment',
  'refreshWslHostPairing',
  'reconcileWslHostBridgePorts',
  'setWslHostPendingStop',
  'removeWslHostEnvironment',
  'readEnvironmentStoreRecords',
  'readWslHostDeployments'
] as const satisfies readonly EnvironmentStoreCommand['operation'][]

beforeEach(() => submit.mockReset())

describe.each(operationNames)('%s facade', (operation) => {
  const call = async (...args: unknown[]): Promise<unknown> =>
    // oxlint-disable-next-line anti-slop/no-reflect-apply -- This table deliberately checks runtime forwarding across incompatible facade signatures.
    Reflect.apply(operations[operation], undefined, args)
  const args = ['profile', 'selector', { now: 42 }]

  it.each([undefined, { stored: true }])('forwards arguments and returns %j', async (value) => {
    submit.mockResolvedValue({ operation, value })

    await expect(call(...args)).resolves.toBe(value)
    expect(submit).toHaveBeenCalledExactlyOnceWith({ operation, args })
  })

  it('rejects a response for another operation', async () => {
    submit.mockResolvedValue({
      operation: operation === 'listEnvironments' ? 'readWslHostDeployments' : 'listEnvironments',
      value: undefined
    })

    await expect(call(...args)).rejects.toThrow('Unexpected environment store response')
  })

  it('preserves worker errors and turns synchronous failures into rejections', async () => {
    const error = Object.assign(new Error('Store unavailable'), { code: 'runtime_error' })
    submit.mockRejectedValueOnce(error).mockImplementationOnce(() => {
      throw error
    })

    await expect(call(...args)).rejects.toBe(error)
    await expect(call(...args)).rejects.toBe(error)
  })
})

describe('resume pairing facade', () => {
  const offer = {
    v: 2 as const,
    endpoint: 'wss://server.example/runtime',
    publicKeyB64: Buffer.alloc(32, 1).toString('base64'),
    deviceToken: 'device-token',
    pairedDeviceId: 'paired-client'
  }
  const environment = createEnvironmentFromPairingOffer({
    id: 'environment',
    name: 'Server',
    now: 10,
    offer
  })
  const outcome = { environment, reusedPairing: true, endpointChanged: false }
  const args = ['profile', 'selector', { pairingCode: 'pairing-code', now: 42 }] as const

  it('returns the same environment without submitting a repair when none is needed', async () => {
    submit.mockResolvedValue({
      operation: 'refreshEnvironmentFromResumePairingCode',
      value: outcome
    })

    const result = await refreshEnvironmentFromResumePairingCode(...args)

    expect(submit).toHaveBeenCalledExactlyOnceWith({
      operation: 'refreshEnvironmentFromResumePairingCode',
      args: [...args]
    })
    expect(result).toEqual({ ...outcome, repairFromFreshOffer: expect.any(Function) })
    await expect(result.repairFromFreshOffer()).resolves.toBe(environment)
    expect(submit).toHaveBeenCalledTimes(1)
  })

  it('defers fresh-offer repair and preserves the connection dependency', async () => {
    const repair = { offer, now: 42, connectionDependency: 'ssh-tunnel' as const }
    submit.mockResolvedValueOnce({
      operation: 'refreshEnvironmentFromResumePairingCode',
      value: { ...outcome, repair }
    })

    const result = await refreshEnvironmentFromResumePairingCode(...args)

    expect(result).not.toHaveProperty('repair')
    expect(submit).toHaveBeenCalledTimes(1)
    submit.mockResolvedValueOnce({ operation: 'replaceEnvironmentPairing', value: environment })
    await expect(result.repairFromFreshOffer()).resolves.toBe(environment)
    expect(submit).toHaveBeenLastCalledWith({
      operation: 'replaceEnvironmentPairing',
      args: ['profile', environment.id, offer, { now: 42, connectionDependency: 'ssh-tunnel' }]
    })
  })

  it('rejects a mismatched response before constructing a repair callback', async () => {
    submit.mockResolvedValue({ operation: 'listEnvironments', value: outcome })

    await expect(refreshEnvironmentFromResumePairingCode(...args)).rejects.toThrow(
      'Unexpected environment store response'
    )
  })
})
