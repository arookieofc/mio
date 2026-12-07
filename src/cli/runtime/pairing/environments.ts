import {
  addEnvironmentFromPairingCode as addEnvironmentFromPairingCodeInStore,
  listEnvironments,
  removeEnvironment as removeEnvironmentFromStore,
  resolveEnvironment as resolveEnvironmentFromStore,
  resolveEnvironmentPairingOffer as resolveEnvironmentPairingOfferFromStore
} from '../../../shared/remote-runtime/host-store/runtime-environment-store'
import {
  RuntimeEnvironmentStoreError,
  type RuntimeEnvironmentStoreErrorCode
} from '../../../shared/remote-runtime/host-store/runtime-environment-store-records'
import type {
  KnownRuntimeEnvironment,
  PublicKnownRuntimeEnvironment
} from '../../../shared/remote-runtime/host-catalog/runtime-environments'
import type { PairingOffer } from '../../../shared/remote-runtime/pairing/mobile-relay-pairing-offer'
import {
  configureRemoteRuntimeE2EEV2HostLatch,
  remoteRuntimeE2EEV2HostLatchStore
} from '../../../shared/remote-runtime/e2ee/node/remote-runtime-e2ee-v2-host-latch'
import { forgetEnvironmentMetadata } from '../../../main/ipc/runtime-environments/catalog/runtime-environment-metadata-cleanup'
import { RuntimeClientError } from '../connection/types'

export type EnvironmentAddResult = {
  environment: PublicKnownRuntimeEnvironment
}

export type EnvironmentRemoveResult = {
  removed: PublicKnownRuntimeEnvironment
}

export async function addEnvironmentFromPairingCode(
  userDataPath: string,
  args: { name: string; pairingCode: string; now?: number }
): Promise<KnownRuntimeEnvironment> {
  return await translateStoreError(
    async () => await addEnvironmentFromPairingCodeInStore(userDataPath, args)
  )
}

export async function removeEnvironment(
  userDataPath: string,
  selector: string
): Promise<KnownRuntimeEnvironment> {
  return await translateStoreError(async () => {
    const removed = await removeEnvironmentFromStore(userDataPath, selector)
    const remaining = await listEnvironments(userDataPath)
    await forgetEnvironmentMetadata(userDataPath, removed.id)
    forgetUnreferencedHostPins(userDataPath, removed, remaining)
    return removed
  })
}

export async function resolveEnvironment(
  userDataPath: string,
  selector: string
): Promise<KnownRuntimeEnvironment> {
  return await translateStoreError(
    async () => await resolveEnvironmentFromStore(userDataPath, selector)
  )
}

export async function resolveEnvironmentPairingOffer(
  userDataPath: string,
  selector: string
): Promise<PairingOffer> {
  return await translateStoreError(
    async () => await resolveEnvironmentPairingOfferFromStore(userDataPath, selector)
  )
}

export function forgetUnreferencedHostPins(
  userDataPath: string,
  removed: KnownRuntimeEnvironment,
  remaining: readonly KnownRuntimeEnvironment[]
): void {
  configureRemoteRuntimeE2EEV2HostLatch(userDataPath)
  const stillPinned = new Set(
    remaining.flatMap((environment) =>
      environment.endpoints.map(({ publicKeyB64 }) => publicKeyB64)
    )
  )
  const latch = remoteRuntimeE2EEV2HostLatchStore()
  for (const { publicKeyB64 } of removed.endpoints) {
    if (!stillPinned.has(publicKeyB64)) {
      latch.unlatch(publicKeyB64)
    }
  }
}

async function translateStoreError<TResult>(fn: () => Promise<TResult>): Promise<TResult> {
  try {
    return await fn()
  } catch (error) {
    if (error instanceof RuntimeEnvironmentStoreError) {
      throw new RuntimeClientError(toRuntimeClientErrorCode(error.code), error.message)
    }
    throw error
  }
}

function toRuntimeClientErrorCode(
  code: RuntimeEnvironmentStoreErrorCode
): 'invalid_argument' | 'runtime_error' {
  return code
}
