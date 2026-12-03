import type * as core from './runtime-environment-managed-miod-operations'
import { submitEnvironmentStoreCommand } from './runtime-environment-store-worker-client'

export async function addManagedMiodEnvironment(
  ...args: Parameters<typeof core.addManagedMiodEnvironment>
): Promise<ReturnType<typeof core.addManagedMiodEnvironment>> {
  const reply = await submitEnvironmentStoreCommand({
    operation: 'addManagedMiodEnvironment',
    args
  })
  if (reply.operation !== 'addManagedMiodEnvironment') {
    throw new Error('Unexpected environment store response')
  }
  return reply.value
}

export async function removeManagedMiodEnvironment(
  ...args: Parameters<typeof core.removeManagedMiodEnvironment>
): Promise<ReturnType<typeof core.removeManagedMiodEnvironment>> {
  const reply = await submitEnvironmentStoreCommand({
    operation: 'removeManagedMiodEnvironment',
    args
  })
  if (reply.operation !== 'removeManagedMiodEnvironment') {
    throw new Error('Unexpected environment store response')
  }
  return reply.value
}

export async function refreshManagedMiodPairing(
  ...args: Parameters<typeof core.refreshManagedMiodPairing>
): Promise<ReturnType<typeof core.refreshManagedMiodPairing>> {
  const reply = await submitEnvironmentStoreCommand({
    operation: 'refreshManagedMiodPairing',
    args
  })
  if (reply.operation !== 'refreshManagedMiodPairing') {
    throw new Error('Unexpected environment store response')
  }
  return reply.value
}

export async function moveManagedMiodLocalPort(
  ...args: Parameters<typeof core.moveManagedMiodLocalPort>
): Promise<ReturnType<typeof core.moveManagedMiodLocalPort>> {
  const reply = await submitEnvironmentStoreCommand({
    operation: 'moveManagedMiodLocalPort',
    args
  })
  if (reply.operation !== 'moveManagedMiodLocalPort') {
    throw new Error('Unexpected environment store response')
  }
  return reply.value
}

export async function recordManagedMiodMigration(
  ...args: Parameters<typeof core.recordManagedMiodMigration>
): Promise<ReturnType<typeof core.recordManagedMiodMigration>> {
  const reply = await submitEnvironmentStoreCommand({
    operation: 'recordManagedMiodMigration',
    args
  })
  if (reply.operation !== 'recordManagedMiodMigration') {
    throw new Error('Unexpected environment store response')
  }
  return reply.value
}
