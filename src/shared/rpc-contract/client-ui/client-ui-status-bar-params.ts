import * as z from 'zod'
import { lazyZodSchema } from '../../schema/lazy-zod-schema'
import { STATUS_BAR_ITEM_IDS } from '../../status-bar/status-bar-items'

export const StatusBarItem = lazyZodSchema(() => z.enum(STATUS_BAR_ITEM_IDS))

// Older clients still list the removed Gemini CLI usage item; drop it instead of rejecting their list.
export const StatusBarItems = lazyZodSchema(() =>
  z
    .array(z.union([StatusBarItem, z.literal('gemini')]))
    .transform((items) =>
      items.filter((item): item is z.infer<typeof StatusBarItem> => item !== 'gemini')
    )
)
