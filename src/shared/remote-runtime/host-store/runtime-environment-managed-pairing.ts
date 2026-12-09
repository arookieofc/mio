import { findCollidingEnvironmentName } from '../host-catalog/runtime-environment-name-collision'
import {
  createEnvironmentFromPairingOffer,
  PersistedRuntimeEnvironmentSchema,
  type PersistedRuntimeEnvironment
} from '../host-catalog/runtime-environments'
import type { PairingOffer } from '../pairing/mobile-relay-pairing-offer'
import { RuntimeEnvironmentStoreError } from './runtime-environment-store-records'

type EnvironmentIdentity = Pick<PersistedRuntimeEnvironment, 'id' | 'name'>

export function assertNewManagedEnvironmentAvailable(
  environments: readonly EnvironmentIdentity[],
  { id, name }: EnvironmentIdentity
): void {
  if (environments.some((entry) => entry.id === id)) {
    throw new RuntimeEnvironmentStoreError(
      'invalid_argument',
      `A server with id "${id}" already exists.`
    )
  }
  const namesake = findCollidingEnvironmentName(environments, name)
  if (namesake) {
    throw new RuntimeEnvironmentStoreError(
      'invalid_argument',
      `A server named "${namesake.name}" already exists.`
    )
  }
}

export function sameManagedPairing(left: PairingOffer, right: PairingOffer): boolean {
  return (
    left.endpoint === right.endpoint &&
    left.deviceToken === right.deviceToken &&
    left.publicKeyB64 === right.publicKeyB64 &&
    left.pairedDeviceId === right.pairedDeviceId
  )
}

export function rebuildManagedRuntimePairing(
  existing: PersistedRuntimeEnvironment,
  offer: PairingOffer,
  now: number,
  connectionDependency?: 'ssh-tunnel'
): PersistedRuntimeEnvironment {
  return PersistedRuntimeEnvironmentSchema.parse({
    ...createEnvironmentFromPairingOffer({
      id: existing.id,
      name: existing.name,
      now: existing.createdAt,
      offer,
      runtimeId: existing.runtimeId,
      connectionDependency
    }),
    updatedAt: now,
    pairingRevision: Math.max(now, (existing.pairingRevision ?? existing.createdAt) + 1),
    lastUsedAt: existing.lastUsedAt
  })
}
