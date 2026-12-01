import { lazyZodSchema } from '../schema/lazy-zod-schema'
import { z } from 'zod'
import { requiredString } from './rpc-param-primitives'

const SessionId = lazyZodSchema(() => z.string().min(1).max(256))

export const SpeechDesktopStart = lazyZodSchema(() =>
  z.object({
    modelId: requiredString('Missing model ID'),
    hotwords: z.array(z.string().min(1).max(256)).max(256).optional(),
    sessionId: SessionId
  })
)

export const SpeechDesktopAudio = lazyZodSchema(() =>
  z.object({
    sessionId: SessionId,
    audioBase64: z.string().min(1, 'Missing audio chunk').max(1_800_000),
    sampleRate: z.number().finite().positive()
  })
)

export const SpeechDesktopSession = lazyZodSchema(() => z.object({ sessionId: SessionId }))

export const SpeechDesktopModelAction = lazyZodSchema(() =>
  z.object({
    modelId: requiredString('Missing model ID')
  })
)

export const SpeechDesktopApiKey = lazyZodSchema(() =>
  z.object({
    apiKey: z.string().min(1).max(4096)
  })
)

export const SpeechDesktopEventsUnsubscribe = lazyZodSchema(() =>
  z.object({
    subscriptionId: requiredString('Missing subscription ID')
  })
)
