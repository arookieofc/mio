import type { NativeChatTurnDiffFile } from '../../../../../../shared/native-chat/tools/native-chat-turn-diffs'
import type { ChatTurnDiffSessionRecord } from '@/store/native-chat/chat-turn-diffs-store'
import { chatChangeFileComparisonKey } from '@/store/native-chat/chat-turn-diffs-summary'
import {
  filterChatChangeFiles,
  formatChatChangeDisplayPath,
  type ChatChangeDisplayPath
} from './chat-changes-projection'

export type ChatDiffTimelineStep = {
  turnKey: string
  turnNumber: number
  promptPreview?: string
  added: number
  removed: number
  cumulativeAdded: number
  cumulativeRemoved: number
  fileCount: number
  files: readonly NativeChatTurnDiffFile[]
}

export type ChatDiffTimelineFileChurn = ChatChangeDisplayPath & {
  key: string
  path: string
  added: number
  removed: number
  turnCount: number
  proportion: number
}

export type ChatDiffTimeline = {
  steps: readonly ChatDiffTimelineStep[]
  fileChurn: readonly ChatDiffTimelineFileChurn[]
  totalAdded: number
  totalRemoved: number
}

export const EMPTY_CHAT_DIFF_TIMELINE: ChatDiffTimeline = {
  steps: [],
  fileChurn: [],
  totalAdded: 0,
  totalRemoved: 0
}

/**
 * Cumulative churn counts every edit event, so re-editing one line still adds churn.
 * Turns whose files all miss the active filter are omitted, matching the by-turn list.
 */
export function buildChatDiffTimeline(
  record: ChatTurnDiffSessionRecord,
  filterQuery: string,
  rootPath: string | null
): ChatDiffTimeline {
  const steps: ChatDiffTimelineStep[] = []
  const churnByKey = new Map<string, Omit<ChatDiffTimelineFileChurn, 'proportion'>>()
  const comparisonRoot =
    rootPath ?? record.fileLinkContext?.pathBase ?? record.fileLinkContext?.worktreePath ?? null
  let cumulativeAdded = 0
  let cumulativeRemoved = 0

  for (const [index, turnKey] of record.turnOrder.entries()) {
    const diff = record.turnDiffs.get(turnKey)
    if (!diff) {
      continue
    }
    const files = filterChatChangeFiles(diff.files, filterQuery, rootPath)
    if (files.length === 0) {
      continue
    }
    let added = 0
    let removed = 0
    for (const file of files) {
      added += file.added
      removed += file.removed
      const key = chatChangeFileComparisonKey(file.path, comparisonRoot)
      const display = formatChatChangeDisplayPath(file.path, rootPath)
      const existing = churnByKey.get(key)
      if (existing) {
        existing.path = file.path
        existing.fileName = display.fileName
        existing.relativePath = display.relativePath
        existing.dirPath = display.dirPath
        existing.added += file.added
        existing.removed += file.removed
        existing.turnCount += 1
      } else {
        churnByKey.set(key, {
          key,
          path: file.path,
          ...display,
          added: file.added,
          removed: file.removed,
          turnCount: 1
        })
      }
    }
    cumulativeAdded += added
    cumulativeRemoved += removed
    const meta = record.turnMetaByKey.get(turnKey)
    steps.push({
      turnKey,
      turnNumber: meta?.turnNumber ?? index + 1,
      promptPreview: meta?.promptPreview,
      added,
      removed,
      cumulativeAdded,
      cumulativeRemoved,
      fileCount: files.length,
      files
    })
  }

  const sortedChurn = Array.from(churnByKey.values()).sort(
    (left, right) =>
      right.added + right.removed - (left.added + left.removed) ||
      left.relativePath.localeCompare(right.relativePath)
  )
  const maxChurn = Math.max(1, ...sortedChurn.map((entry) => entry.added + entry.removed))

  return {
    steps,
    fileChurn: sortedChurn.map((entry) => ({
      ...entry,
      proportion: (entry.added + entry.removed) / maxChurn
    })),
    totalAdded: cumulativeAdded,
    totalRemoved: cumulativeRemoved
  }
}

export function resolveChatDiffTimelineTurnKey(
  steps: readonly ChatDiffTimelineStep[],
  requestedTurnKey: string | null
): string | null {
  if (steps.length === 0) {
    return null
  }
  if (requestedTurnKey && steps.some((step) => step.turnKey === requestedTurnKey)) {
    return requestedTurnKey
  }
  return steps.at(-1)!.turnKey
}
