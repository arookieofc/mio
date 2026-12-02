import { z } from 'zod'
import { lazyZodSchema } from '../../schema/lazy-zod-schema'
import { OptionalString, requiredString } from '../rpc-param-primitives'

export const ListNotifications = lazyZodSchema(() =>
  z.object({
    // Preserve Enterprise host through Zod parsing so gh requests target the correct host.
    host: OptionalString,
    all: z.boolean().optional(),
    participating: z.boolean().optional()
  })
)

export const NotificationThread = lazyZodSchema(() =>
  z.object({
    threadId: requiredString('Missing notification thread id'),
    host: OptionalString
  })
)

export const MarkAllNotificationsRead = lazyZodSchema(() =>
  z.object({
    host: OptionalString,
    lastReadAt: OptionalString
  })
)
