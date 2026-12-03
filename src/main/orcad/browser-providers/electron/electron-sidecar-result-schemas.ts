import * as z from 'zod'
import { lazyZodSchema } from '../../../../shared/schema/lazy-zod-schema'
import { ElectronSidecarTabSchema } from './electron-sidecar-tab-registry'

// Split from electron-serve-browser-process.ts to keep it under the max-lines limit.
export const BrowserPageResult = lazyZodSchema(() =>
  z.object({ browserPageId: z.string() }).passthrough()
)
export const BrowserCloseResult = lazyZodSchema(() =>
  z.object({ closed: z.boolean() }).passthrough()
)
export const BrowserTabListResult = lazyZodSchema(() =>
  z.object({ tabs: z.array(ElectronSidecarTabSchema) }).passthrough()
)
export const RuntimeStatusResult = lazyZodSchema(() =>
  z.object({ capabilities: z.array(z.string()).optional() }).passthrough()
)
