import { z } from 'zod'
import { lazyZodSchema } from '../../schema/lazy-zod-schema'
import { FileOpen } from '../filesystem/files-target-params'
import type { OpenIdeaCompletion, OpenIdeaRange } from './openidea-params'

export const OpenIdeaDocumentParams = lazyZodSchema(() => {
  const offset = z.number().int().nonnegative()
  const version = offset
  const handle = z.uuid()
  const position = z.object({ line: offset, col: offset })
  return FileOpen.extend({
    operation: z.discriminatedUnion('kind', [
      z.object({ kind: z.literal('open'), text: z.string().max(1_000_000) }),
      z.object({
        kind: z.literal('edit'),
        handle,
        version,
        changes: z
          .array(z.object({ from: offset, to: offset, insert: z.string().max(1_000_000) }))
          .max(16384)
      }),
      z.object({
        kind: z.literal('complete'),
        handle,
        version,
        pos: position,
        trigger: z.string().max(4).nullable()
      }),
      z.object({
        kind: z.literal('navigate'),
        handle,
        version,
        pos: position,
        action: z.enum([
          'definition',
          'declaration',
          'typeDefinition',
          'implementation',
          'references'
        ])
      }),
      z.object({ kind: z.literal('hover'), handle, version, pos: position }),
      z.object({ kind: z.literal('signature'), handle, version, pos: position }),
      z.object({ kind: z.literal('prepareRename'), handle, version, pos: position }),
      z.object({
        kind: z.literal('previewRename'),
        handle,
        version,
        pos: position,
        newName: z.string().trim().min(1).max(4096)
      }),
      z.object({
        kind: z.literal('applyRename'),
        handle,
        version,
        ticket: z.uuid(),
        drafts: z.array(handle).max(4096).optional()
      }),
      z.object({
        kind: z.literal('renameDraft'),
        handle,
        ticket: z.uuid(),
        draft: z.uuid(),
        offset
      }),
      z.object({ kind: z.literal('renameStatus'), handle, ticket: z.uuid() }),
      z.object({ kind: z.literal('outline'), handle, version }),
      z.object({ kind: z.literal('diagnostics'), handle, version }),
      z.object({ kind: z.literal('renew'), handle }),
      z.object({ kind: z.literal('close'), handle })
    ])
  })
})

export type OpenIdeaDocumentOperation = z.infer<typeof OpenIdeaDocumentParams>['operation']
export type OpenIdeaDiagnostic = {
  range: OpenIdeaRange
  severity: 'error' | 'warning' | 'info' | 'hint'
  message: string
  source: string | null
  code: string | null
  deprecated?: boolean
  unnecessary?: boolean
}
export type OpenIdeaHover = { contents: { value: string }; range: OpenIdeaRange | null }
export type OpenIdeaSignatureHelp = {
  signatures: {
    label: string
    documentation: { value: string } | null
    parameters: [number, number][]
  }[]
  activeSignature: number
  activeParameter: number
}

export type OpenIdeaOutlineItem = {
  name: string
  detail: string | null
  kind: string
  range: OpenIdeaRange
  selection_range: OpenIdeaRange
  children: OpenIdeaOutlineItem[]
}
export type OpenIdeaLocation = { path: string; range: OpenIdeaRange; uri?: string | null }
export type OpenIdeaNavigationAction = Extract<
  OpenIdeaDocumentOperation,
  { kind: 'navigate' }
>['action']
export type OpenIdeaRenameFile = {
  path: string
  edits: { range: OpenIdeaRange; new_text: string }[]
}
export type OpenIdeaRenamePreview = {
  kind: 'renamePreview'
  ticket: string
  files: OpenIdeaRenameFile[]
}
export type OpenIdeaDocumentResult =
  | { kind: 'renameRange'; range: OpenIdeaRange | null }
  | OpenIdeaRenamePreview
  | { kind: 'renameApplied' }
  | { kind: 'renameStatus'; applied: boolean }
  | { kind: 'renameDraft'; text: string; remaining: boolean }
  | { kind: 'outline'; items: OpenIdeaOutlineItem[] }
  | { kind: 'locations'; items: OpenIdeaLocation[]; incomplete: boolean }
  | { kind: 'hover'; hover: OpenIdeaHover | null }
  | { kind: 'signature'; help: OpenIdeaSignatureHelp | null }
  | { kind: 'opened'; handle: string; version: number }
  | { kind: 'updated'; version: number }
  | { kind: 'conflict'; version: number; text: string }
  | { kind: 'expired' | 'closed' | 'renewed' }
  | { kind: 'completion'; items: OpenIdeaCompletion[] }
  | { kind: 'diagnostics'; items: OpenIdeaDiagnostic[] }
