import {
  normalizeRuntimePathForComparison,
  resolveRuntimePath
} from '../../../../shared/file-access/cross-platform-path'
import type {
  NativeChatTurnDiff,
  NativeChatTurnDiffFile,
  NativeChatTurnDiffSummary
} from '../../../../shared/native-chat/tools/native-chat-turn-diffs'
import type { NativeChatFileLinkContext } from '@/components/native-chat/links/actions/native-chat-file-link-context'

import type { ChatTurnDiffSessionRecord } from './chat-turn-diffs-store'
const EMPTY_SUMMARY: NativeChatTurnDiffSummary = {
  fileCount: 0,
  added: 0,
  removed: 0,
  truncated: false
}

export function chatChangeFileComparisonKey(filePath: string, rootPath?: string | null): string {
  const resolved = rootPath ? resolveRuntimePath(rootPath, filePath) : filePath
  return normalizeRuntimePathForComparison(resolved)
}

export function computeSessionSummary(
  turnDiffs: ReadonlyMap<string, NativeChatTurnDiff>,
  fileLinkContext: NativeChatFileLinkContext | null
): NativeChatTurnDiffSummary {
  if (turnDiffs.size === 0) {
    return EMPTY_SUMMARY
  }
  const basePath = fileLinkContext?.pathBase ?? fileLinkContext?.worktreePath ?? null
  const uniquePaths = new Set<string>()
  let added = 0
  let removed = 0
  let truncated = false
  for (const diff of turnDiffs.values()) {
    truncated ||= diff.truncated
    for (const file of diff.files) {
      uniquePaths.add(chatChangeFileComparisonKey(file.path, basePath))
      added += file.added
      removed += file.removed
    }
  }
  return {
    fileCount: uniquePaths.size,
    added,
    removed,
    truncated
  }
}

export function aggregateChatTurnDiffFiles(
  record: Pick<ChatTurnDiffSessionRecord, 'turnOrder' | 'turnDiffs' | 'fileLinkContext'>,
  rootPath?: string | null
): NativeChatTurnDiffFile[] {
  const basePath =
    rootPath ?? record.fileLinkContext?.pathBase ?? record.fileLinkContext?.worktreePath ?? null
  const byKey = new Map<string, NativeChatTurnDiffFile>()
  for (const turnKey of record.turnOrder) {
    const turnDiff = record.turnDiffs.get(turnKey)
    if (!turnDiff) {
      continue
    }
    for (const file of turnDiff.files) {
      const key = chatChangeFileComparisonKey(file.path, basePath)
      const existing = byKey.get(key)
      if (!existing) {
        byKey.set(key, {
          ...file,
          edits: [...file.edits]
        })
      } else {
        existing.path = file.path
        existing.added += file.added
        existing.removed += file.removed
        existing.truncated ||= file.truncated
        existing.target = file.target
        existing.edits.push(...file.edits)
      }
    }
  }
  return Array.from(byKey.values())
}
