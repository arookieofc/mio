import { z } from 'zod'
import { BrowserTarget, ExpectUrlBrowserTarget, requiredString } from '../rpc-param-primitives'
import { lazyZodSchema } from '../../schema/lazy-zod-schema'

export const Reload = lazyZodSchema(() =>
  ExpectUrlBrowserTarget.extend({
    ignoreCache: z.boolean().optional()
  })
)

export const CertificateProceed = lazyZodSchema(() =>
  BrowserTarget.extend({
    challengeId: requiredString('Missing required challengeId')
  })
)
