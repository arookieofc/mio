import { BrowserTarget, requiredString } from '../rpc-param-primitives'
import { lazyZodSchema } from '../../schema/lazy-zod-schema'

export const CertificateProceed = lazyZodSchema(() =>
  BrowserTarget.extend({
    challengeId: requiredString('Missing required challengeId')
  })
)
