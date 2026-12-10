import { environmentStoreOperation } from './runtime-environment-store-operation'

export const addManagedMiodEnvironment = environmentStoreOperation('addManagedMiodEnvironment')
export const removeManagedMiodEnvironment = environmentStoreOperation(
  'removeManagedMiodEnvironment'
)
export const refreshManagedMiodPairing = environmentStoreOperation('refreshManagedMiodPairing')
export const moveManagedMiodLocalPort = environmentStoreOperation('moveManagedMiodLocalPort')
export const recordManagedMiodMigration = environmentStoreOperation('recordManagedMiodMigration')
