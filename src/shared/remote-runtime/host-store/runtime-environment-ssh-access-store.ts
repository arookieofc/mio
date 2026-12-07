import { environmentStoreOperation } from './runtime-environment-store-operation'

export const prepareRuntimeEnvironmentSshAccessLink = environmentStoreOperation(
  'prepareRuntimeEnvironmentSshAccessLink'
)
export const linkVerifiedRuntimeEnvironmentSshAccess = environmentStoreOperation(
  'linkVerifiedRuntimeEnvironmentSshAccess'
)
export const prepareRuntimeEnvironmentSshAccessUnlink = environmentStoreOperation(
  'prepareRuntimeEnvironmentSshAccessUnlink'
)
export const completeRuntimeEnvironmentSshAccessUnlink = environmentStoreOperation(
  'completeRuntimeEnvironmentSshAccessUnlink'
)
export const cancelRuntimeEnvironmentSshAccessLink = environmentStoreOperation(
  'cancelRuntimeEnvironmentSshAccessLink'
)
