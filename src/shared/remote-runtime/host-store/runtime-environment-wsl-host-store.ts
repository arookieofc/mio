import { environmentStoreOperation } from './runtime-environment-store-operation'

export const findWslHostDeployment = environmentStoreOperation('findWslHostDeployment')
export const addWslHostEnvironment = environmentStoreOperation('addWslHostEnvironment')
export const refreshWslHostPairing = environmentStoreOperation('refreshWslHostPairing')
export const reconcileWslHostBridgePorts = environmentStoreOperation('reconcileWslHostBridgePorts')
export const setWslHostPendingStop = environmentStoreOperation('setWslHostPendingStop')
export const removeWslHostEnvironment = environmentStoreOperation('removeWslHostEnvironment')
