import { z } from 'zod'
import { lazyZodSchema } from '../../schema/lazy-zod-schema'
import { WorktreeSelector } from '../filesystem/files-target-params'

export const OpenIdeaToolReadParams = lazyZodSchema(() =>
  WorktreeSelector.extend({ handle: z.uuid().optional() })
)
export const OpenIdeaToolInstallParams = lazyZodSchema(() =>
  WorktreeSelector.extend({
    operation: z.discriminatedUnion('kind', [
      z.object({
        kind: z.literal('install'),
        handle: z.uuid(),
        name: z.string().min(1).max(256),
        expectedRoot: z.string().min(1)
      }),
      z.object({
        kind: z.literal('installService'),
        method: z.enum(['prebuilt', 'source']).optional(),
        handle: z.uuid(),
        expectedRoot: z.string().min(1)
      }),
      z.object({ kind: z.literal('cancel'), handle: z.uuid() })
    ])
  })
)
export type ServiceInstallMethod = 'prebuilt' | 'source'
export type ToolInstallOperation = z.infer<typeof OpenIdeaToolInstallParams>['operation']
export type ProjectTool = {
  name: string
  displayName: string
  kind: 'languageServer' | 'debugger'
  status: 'installed' | 'onPath' | 'custom' | 'missing'
  languages: string[]
  version: string | null
  path: string | null
  canInstall: boolean
  reason: string | null
}
export type ToolInstall = {
  handle: string
  name: string
  state:
    | 'installing'
    | 'cancelling'
    | 'activating'
    | 'installed'
    | 'cancelled'
    | 'failed'
    | 'activationFailed'
  message: string
  fraction: number | null
}
export type ProjectToolCatalog =
  | {
      kind: 'service'
      root: string
      canInstall: boolean
      prebuild?: 'local' | 'release'
      latest: ToolInstall | null
    }
  | { kind: 'restricted'; root: string }
  | { kind: 'catalog'; root: string; tools: ProjectTool[]; latest: ToolInstall | null }
