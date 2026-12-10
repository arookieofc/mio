import type { AgentJournalRenderItem } from '../../../../../shared/agent-session/journal/agent-session-journal-types'
import { isNativeChatFileCountPath } from '../../../../../shared/native-chat/tools/native-chat-edit-patch-files'
import { nativeChatFullCommand } from '../../../../../shared/native-chat/tools/native-chat-tool-input-text'
import { nativeChatToolCategory } from '../../../../../shared/native-chat/tools/native-chat-tool-icon'
import { toolFilePath } from '../../../../../shared/native-chat/tools/native-chat-tool-summary'

export const PIPELINE_EVIDENCE_PREVIEW_MAX = 1200

export type PipelineEvidenceKind = 'tool-call' | 'diff' | 'approval'
export type PipelineEvidenceFilterKind = PipelineEvidenceKind | 'all'
export type PipelineEvidenceStatus =
  | 'running'
  | 'completed'
  | 'failed'
  | 'pending'
  | 'resolved'
  | 'cancelled'

export type PipelineEvidenceEntry = {
  id: string
  kind: PipelineEvidenceKind
  status: PipelineEvidenceStatus
  title: string
  detail: string | null
  timestamp: number
  preview: string | null
  command: boolean
  filePath: string | null
}

export type PipelineEvidenceScope = {
  startedAt: number
  before?: number
  audit?: boolean
}

export type PipelineEvidenceQuery = {
  query?: string
  kind?: PipelineEvidenceFilterKind
  status?: PipelineEvidenceStatus | 'all'
}

function bounded(value: string | null | undefined): string | null {
  const text = value?.trim()
  if (!text) {
    return null
  }
  return text.length > PIPELINE_EVIDENCE_PREVIEW_MAX
    ? `${text.slice(0, PIPELINE_EVIDENCE_PREVIEW_MAX)}…`
    : text
}

function jsonPreview(value: unknown): string | null {
  if (value === null || value === undefined) {
    return null
  }
  if (typeof value === 'string') {
    return bounded(value)
  }
  try {
    return bounded(JSON.stringify(value, null, 2))
  } catch {
    return null
  }
}

function fileEvidence(item: AgentJournalRenderItem): PipelineEvidenceEntry | null {
  const { body } = item
  if (body.kind === 'diff') {
    if (!body.paths?.length && isNativeChatFileCountPath(body.path)) {
      return null
    }
    return {
      id: item.itemId,
      kind: 'diff',
      status: 'completed',
      title: body.paths?.join(', ') ?? body.path,
      detail: body.paths?.length ? `${body.paths.length} files` : null,
      timestamp: item.observedAt,
      preview: bounded(body.patch.head),
      command: false,
      filePath: body.paths?.[0] ?? body.path
    }
  }
  if (
    body.kind !== 'tool-call' ||
    body.state !== 'completed' ||
    nativeChatFullCommand(body.input)
  ) {
    return null
  }
  const category = nativeChatToolCategory(body.name, body.mcpIdentity)
  const path = toolFilePath(body.input)
  if (
    !path ||
    isNativeChatFileCountPath(path) ||
    (category !== 'read' && category !== 'fileChange')
  ) {
    return null
  }
  return {
    id: item.itemId,
    kind: 'tool-call',
    status: 'completed',
    title: body.name,
    detail: path,
    timestamp: item.observedAt,
    preview: jsonPreview(body.input),
    command: false,
    filePath: path
  }
}

function activityEvidence(item: AgentJournalRenderItem): PipelineEvidenceEntry | null {
  const { body } = item
  if (body.kind === 'tool-call') {
    const command = nativeChatFullCommand(body.input)
    return {
      id: item.itemId,
      kind: 'tool-call',
      status: body.state,
      title: body.name,
      detail: command ?? toolFilePath(body.input),
      timestamp: item.observedAt,
      preview: bounded(command ?? jsonPreview(body.input)),
      command: command !== null,
      filePath: toolFilePath(body.input)
    }
  }
  if (body.kind === 'diff') {
    return {
      id: item.itemId,
      kind: 'diff',
      status: 'completed',
      title: body.paths?.join(', ') ?? body.path,
      detail: body.paths?.length ? `${body.paths.length} files` : null,
      timestamp: item.observedAt,
      preview: bounded(body.patch.head),
      command: false,
      filePath: body.paths?.[0] ?? body.path
    }
  }
  if (body.kind === 'approval') {
    return {
      id: item.itemId,
      kind: 'approval',
      status: body.resolution.state,
      title: body.title,
      detail: body.description ?? body.toolName ?? null,
      timestamp: item.observedAt,
      preview: bounded(body.detail),
      command: false,
      filePath: body.blockedPath ?? null
    }
  }
  return null
}

export function buildPipelineEvidenceEntries(
  items: readonly AgentJournalRenderItem[],
  scope: PipelineEvidenceScope
): PipelineEvidenceEntry[] {
  const before = scope.before ?? Number.POSITIVE_INFINITY
  return items.toReversed().flatMap((item) => {
    if (item.observedAt < scope.startedAt || item.observedAt > before) {
      return []
    }
    const entry = scope.audit ? fileEvidence(item) : activityEvidence(item)
    return entry ? [entry] : []
  })
}

export function filterPipelineEvidence(
  entries: readonly PipelineEvidenceEntry[],
  { query = '', kind = 'all', status = 'all' }: PipelineEvidenceQuery
): PipelineEvidenceEntry[] {
  const needle = query.trim().toLowerCase()
  return entries.filter((entry) => {
    if (kind !== 'all' && entry.kind !== kind) {
      return false
    }
    if (status !== 'all' && entry.status !== status) {
      return false
    }
    return (
      !needle ||
      [entry.title, entry.detail, entry.preview, entry.filePath].some((value) =>
        value?.toLowerCase().includes(needle)
      )
    )
  })
}

/** Never falls back to a stale first row: zero matches yield no active entry. */
export function resolveActivePipelineEvidence(
  entries: readonly PipelineEvidenceEntry[],
  activeId: string | undefined
): PipelineEvidenceEntry | null {
  if (!entries.length) {
    return null
  }
  return entries.find((entry) => entry.id === activeId) ?? entries[0] ?? null
}
