import {
  normalizeRuntimePathSeparators,
  relativePathInsideRoot,
  resolveRuntimePath
} from '../../../../../../shared/file-access/cross-platform-path'
import type { NativeChatDiffTarget } from '../../../../../../shared/native-chat/tools/native-chat-turn-diffs'
import type { ChatTurnDiffSessionRecord } from '@/store/native-chat/chat-turn-diffs-store'
import { chatChangeFileComparisonKey } from '@/store/native-chat/chat-turn-diffs-summary'

export type OverlapTouch = {
  tabId: string
  sessionId: string | null
  latestTurnKey: string
  turnCount: number
  added: number
  removed: number
  timestamp: number | null
  target: NativeChatDiffTarget
}

type FileTouch = OverlapTouch & { displayPath: string }

export type ConcurrentFileOverlap = {
  canonicalPath: string
  displayPath: string
  currentTabFile: OverlapTouch | null
  peerTouches: OverlapTouch[]
}

export type ConcurrentFileOverlapSummary = { files: ConcurrentFileOverlap[]; chatCount: number }

function sessionKey(touch: Pick<OverlapTouch, 'tabId' | 'sessionId'>): string {
  return touch.sessionId ? `session:${touch.sessionId}` : `tab:${touch.tabId}`
}

function compareText(left: string, right: string): number {
  return left < right ? -1 : Number(left > right)
}

function compareTouches(left: OverlapTouch, right: OverlapTouch): number {
  return (right.timestamp ?? 0) - (left.timestamp ?? 0) || compareText(left.tabId, right.tabId)
}

function collectFileTouches(record: ChatTurnDiffSessionRecord, rootPath: string | null) {
  const byPath = new Map<string, FileTouch>()
  const base = record.fileLinkContext?.pathBase ?? record.fileLinkContext?.worktreePath ?? rootPath
  for (const turnKey of record.turnOrder) {
    const turn = record.turnDiffs.get(turnKey)
    if (!turn) {
      continue
    }
    for (const file of turn.files) {
      const spelling = normalizeRuntimePathSeparators(file.path).replace(/^(?:\.\/)+/, '')
      const resolved = base ? resolveRuntimePath(base, spelling) : spelling
      const canonicalPath = chatChangeFileComparisonKey(resolved)
      const previous = byPath.get(canonicalPath)
      byPath.set(canonicalPath, {
        displayPath: (rootPath && relativePathInsideRoot(rootPath, resolved)) || resolved,
        tabId: record.tabId,
        sessionId: record.sessionId,
        latestTurnKey: turnKey,
        turnCount: (previous?.turnCount ?? 0) + Number(previous?.latestTurnKey !== turnKey),
        added: (previous?.added ?? 0) + file.added,
        removed: (previous?.removed ?? 0) + file.removed,
        timestamp: record.turnMetaByKey.get(turnKey)?.timestamp ?? null,
        target: file.target
      })
    }
  }
  return byPath
}

function churn(file: ConcurrentFileOverlap): number {
  const current = file.currentTabFile
  return file.peerTouches.reduce(
    (sum, peer) => sum + peer.added + peer.removed,
    current ? current.added + current.removed : 0
  )
}

export function buildConcurrentFileOverlap({
  currentTabId,
  currentSessionId,
  records,
  rootPath
}: {
  currentTabId: string | null
  currentSessionId: string | null
  records: readonly ChatTurnDiffSessionRecord[]
  rootPath: string | null
}): ConcurrentFileOverlapSummary {
  if (records.length < 2) {
    return { files: [], chatCount: 0 }
  }
  const currentRecord = records.find((record) => record.tabId === currentTabId)
  const workspace = currentRecord?.worktreeId ?? records[0]?.worktreeId
  const byPath = new Map<string, FileTouch[]>()
  for (const record of records) {
    if (record.worktreeId !== workspace || record.sessionSummary.fileCount === 0) {
      continue
    }
    for (const [path, touch] of collectFileTouches(record, rootPath)) {
      const touches = byPath.get(path)
      if (touches) {
        touches.push(touch)
      } else {
        byPath.set(path, [touch])
      }
    }
  }
  const files: ConcurrentFileOverlap[] = []
  const chats = new Set<string>()
  for (const [canonicalPath, touches] of byPath) {
    if (touches.length < 2) {
      continue
    }
    const ordered = touches.sort(compareTouches)
    const currentTabFile =
      ordered.find((touch) => touch.tabId === currentTabId) ??
      ordered.find((touch) => currentSessionId && touch.sessionId === currentSessionId) ??
      null
    const peers = new Map<string, FileTouch>()
    for (const touch of ordered) {
      const key = sessionKey(touch)
      if ((currentTabFile && key === sessionKey(currentTabFile)) || peers.has(key)) {
        continue
      }
      peers.set(key, touch)
    }
    if (peers.size + Number(Boolean(currentTabFile)) < 2) {
      continue
    }
    const peerTouches = [...peers.values()]
    for (const key of peers.keys()) {
      chats.add(key)
    }
    if (currentTabFile) {
      chats.add(sessionKey(currentTabFile))
    }
    files.push({
      canonicalPath,
      displayPath: (currentTabFile ?? peerTouches[0]!).displayPath,
      currentTabFile,
      peerTouches
    })
  }
  files.sort(
    (left, right) =>
      Number(Boolean(right.currentTabFile)) - Number(Boolean(left.currentTabFile)) ||
      churn(right) - churn(left) ||
      compareText(left.canonicalPath, right.canonicalPath)
  )
  return { files, chatCount: chats.size }
}
