import { z } from 'zod'
import { lazyZodSchema } from '../../schema/lazy-zod-schema'
import { FileOpen } from '../filesystem/files-target-params'
import type { OpenIdeaCompletion, OpenIdeaRange } from './openidea-params'

export const OpenIdeaDocumentParams = lazyZodSchema(() => {
  const offset = z.number().int().nonnegative()
  const version = offset
  const handle = z.uuid()
  const position = z.object({ line: offset, col: offset })
  const range = z.object({ start: position, end: position })
  const direction = z.enum(['incoming', 'outgoing'])
  const draftPage = { handle, ticket: z.uuid(), draft: z.uuid(), offset }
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
        kind: z.literal('resolveCompletion'),
        handle,
        version,
        list: offset,
        index: offset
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
      z.object({ kind: z.literal('inlayHints'), handle, version, range }),
      z.object({ kind: z.literal('callHierarchy'), handle, version, pos: position, direction }),
      z.object({ kind: z.literal('inspectCalls'), pos: position, direction }),
      z.object({ kind: z.literal('typeHierarchy'), handle, version, pos: position, direction }),
      z.object({ kind: z.literal('inspectTypes'), pos: position, direction }),
      z.object({ kind: z.literal('hover'), handle, version, pos: position }),
      z.object({ kind: z.literal('signature'), handle, version, pos: position }),
      z.object({
        kind: z.literal('quickFixes'),
        handle,
        version,
        range
      }),
      z.object({
        kind: z.literal('format'),
        handle,
        version,
        range: range.nullable(),
        options: z.object({ tabSize: z.number().int().min(1).max(256), insertSpaces: z.boolean() })
      }),
      z.object({ kind: z.literal('organizeImports'), handle, version }),
      z.object({ kind: z.literal('previewQuickFix'), handle, version, action: z.uuid() }),
      z.object({ kind: z.literal('workspaceEditStatus'), handle, ticket: z.uuid() }),
      z.object({
        kind: z.literal('undoWorkspaceEdit'),
        handle,
        ticket: z.uuid(),
        drafts: z.array(handle).max(4096)
      }),
      z.object({ kind: z.literal('prepareRename'), handle, version, pos: position }),
      z.object({
        kind: z.literal('previewRename'),
        handle,
        version,
        pos: position,
        newName: z.string().trim().min(1).max(4096)
      }),
      z.object({
        kind: z.enum(['applyRename', 'applyWorkspaceEdit']),
        handle,
        version,
        ticket: z.uuid(),
        drafts: z.array(handle).max(4096).optional()
      }),
      z.object({ kind: z.literal('renameDraft'), ...draftPage }),
      z.object({ kind: z.literal('workspaceEditDraft'), ...draftPage }),
      z.object({ kind: z.literal('renameStatus'), handle, ticket: z.uuid() }),
      z.object({ kind: z.literal('outline'), handle, version }),
      z.object({ kind: z.literal('diagnostics'), handle, version }),
      z.object({ kind: z.literal('renew'), handle, drafts: z.array(handle).optional() }),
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
export type OpenIdeaTextEdit = { range: OpenIdeaRange; new_text: string }
export type OpenIdeaRenameFile = {
  path: string
  edits: OpenIdeaTextEdit[]
}
export type OpenIdeaRenamePreview = {
  kind: 'renamePreview'
  ticket: string
  files: OpenIdeaRenameFile[]
}
export type OpenIdeaQuickFix = {
  id: string
  title: string
  disabled: string | null
}
export type OpenIdeaEditStatus = {
  kind: 'workspaceEditStatus'
  phase: 'preview' | 'applied' | 'undone'
  canUndo: boolean
}
export type OpenIdeaInlayHint = {
  position: OpenIdeaRange['start']
  label: string
  kind: 'type' | 'parameter' | 'closingLabel' | 'other'
  paddingLeft: boolean
  paddingRight: boolean
  tooltip: string | null
}
export type OpenIdeaHierarchyDirection = 'incoming' | 'outgoing'
export type OpenIdeaHierarchyItem = {
  name: string
  detail?: string | null
  path: string
  uri?: string | null
  selectionRange: OpenIdeaRange
  fromPath?: string | null
  fromRanges: OpenIdeaRange[]
}
export type OpenIdeaHierarchy = {
  root?: OpenIdeaHierarchyItem | null
  items: OpenIdeaHierarchyItem[]
  incomplete: string | null
}
export type OpenIdeaDocumentResult =
  | { kind: 'inlayHints'; hints: OpenIdeaInlayHint[] }
  | { kind: 'callHierarchy' | 'typeHierarchy'; hierarchy: OpenIdeaHierarchy }
  | { kind: 'quickFixes'; actions: OpenIdeaQuickFix[] }
  | { kind: 'textEdits'; edits: OpenIdeaTextEdit[] }
  | OpenIdeaEditStatus
  | { kind: 'renameRange'; range: OpenIdeaRange | null }
  | OpenIdeaRenamePreview
  | { kind: 'renameApplied' }
  | { kind: 'renameStatus'; applied: boolean }
  | { kind: 'renameDraft' | 'workspaceEditDraft'; text: string; remaining: boolean }
  | {
      kind: 'workspaceEditPreview'
      ticket: string
      files: OpenIdeaRenameFile[]
      hasCommand: boolean
    }
  | { kind: 'outline'; items: OpenIdeaOutlineItem[] }
  | { kind: 'locations'; items: OpenIdeaLocation[]; incomplete: boolean }
  | { kind: 'hover'; hover: OpenIdeaHover | null }
  | { kind: 'signature'; help: OpenIdeaSignatureHelp | null }
  | { kind: 'opened'; handle: string; version: number }
  | { kind: 'updated'; version: number }
  | { kind: 'conflict'; version: number; text: string }
  | { kind: 'expired' | 'closed' | 'renewed' }
  | {
      kind: 'completion'
      list?: number
      items: OpenIdeaCompletion[]
      unavailable?: 'languageServer' | 'projectTrust'
    }
  | { kind: 'resolvedCompletion'; item: OpenIdeaCompletion | null }
  | { kind: 'diagnostics'; items: OpenIdeaDiagnostic[] }
