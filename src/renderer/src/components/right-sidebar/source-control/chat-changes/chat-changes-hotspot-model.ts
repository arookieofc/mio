import type { ChatTurnDiffSessionRecord } from '@/store/native-chat/chat-turn-diffs-store'
import { chatChangeFileComparisonKey } from '@/store/native-chat/chat-turn-diffs-summary'
import type { NativeChatDiffTarget } from '../../../../../../shared/native-chat/tools/native-chat-turn-diffs'
import { buildTreemapLayout } from '../../../status-bar/workspace-storage/overview/workspace-space-layout'
import {
  filterChatChangeFiles,
  formatChatChangeDisplayPath,
  type ChatChangeDisplayPath
} from './chat-changes-projection'

export type ChatChangesHotspotMetric = 'churn' | 'turns'

export type ChatChangesHotspotTile = ChatChangeDisplayPath & {
  key: string
  path: string
  added: number
  removed: number
  churn: number
  turnCount: number
  /** Drawn area: line churn for `churn`, distinct turns for `turns`. */
  metric: number
  target: NativeChatDiffTarget
  turnKey: string
  proportion: number
  x: number
  y: number
  width: number
  height: number
}

export type ChatChangesHotspotMap = {
  tiles: readonly ChatChangesHotspotTile[]
  totalFiles: number
  omittedFiles: number
  totalAdded: number
  totalRemoved: number
  totalTouches: number
  maxMetric: number
}

type TileGeometry = 'metric' | 'proportion' | 'x' | 'y' | 'width' | 'height'

type HotspotSeed = Omit<ChatChangesHotspotTile, TileGeometry> & {
  turns: Set<string>
}

const DEFAULT_MAX_TILES = 12

/**
 * Aggregate one tile per file across every turn, then slice it proportionally.
 * Equivalent paths merge on the same key used by the session summary; the latest edit keeps the reveal target.
 */
export function buildChatChangesHotspots({
  record,
  filterQuery = '',
  rootPath = null,
  metric = 'churn',
  maxTiles = DEFAULT_MAX_TILES
}: {
  record: Pick<ChatTurnDiffSessionRecord, 'turnOrder' | 'turnDiffs' | 'fileLinkContext'>
  filterQuery?: string
  rootPath?: string | null
  metric?: ChatChangesHotspotMetric
  maxTiles?: number
}): ChatChangesHotspotMap {
  /** The chat's own link base is the fallback root for remote and Folder Workspace sessions. */
  const resolvedRoot =
    rootPath ?? record.fileLinkContext?.pathBase ?? record.fileLinkContext?.worktreePath ?? null
  const comparisonRoot = resolvedRoot
  const seeds = new Map<string, HotspotSeed>()

  for (const turnKey of record.turnOrder) {
    const diff = record.turnDiffs.get(turnKey)
    if (!diff) {
      continue
    }
    for (const file of filterChatChangeFiles(diff.files, filterQuery, resolvedRoot)) {
      const key = chatChangeFileComparisonKey(file.path, comparisonRoot)
      const display = formatChatChangeDisplayPath(file.path, resolvedRoot)
      let seed = seeds.get(key)
      if (!seed) {
        seed = {
          key,
          path: file.path,
          ...display,
          added: 0,
          removed: 0,
          churn: 0,
          turnCount: 0,
          target: file.target,
          turnKey,
          turns: new Set()
        }
        seeds.set(key, seed)
      }
      seed.path = file.path
      seed.fileName = display.fileName
      seed.relativePath = display.relativePath
      seed.dirPath = display.dirPath
      seed.added += file.added
      seed.removed += file.removed
      seed.churn += file.added + file.removed
      seed.target = file.target
      seed.turnKey = turnKey
      seed.turns.add(turnKey)
      seed.turnCount = seed.turns.size
    }
  }

  const all = Array.from(seeds.values())
  const metricOf = (seed: HotspotSeed): number => (metric === 'turns' ? seed.turnCount : seed.churn)
  const maxMetric = Math.max(1, ...all.map(metricOf))
  const ranked = all
    .filter((seed) => metricOf(seed) > 0)
    .sort(
      (left, right) =>
        metricOf(right) - metricOf(left) ||
        left.relativePath.localeCompare(right.relativePath) ||
        left.path.localeCompare(right.path)
    )
  const selected = ranked.slice(0, Math.max(0, maxTiles))
  const selectedByKey = new Map(selected.map((seed) => [seed.key, seed]))
  const rects = buildTreemapLayout(
    selected.map((seed) => ({
      id: seed.key,
      label: seed.fileName,
      sizeBytes: metricOf(seed)
    }))
  )
  const tiles = rects.flatMap((rect) => {
    const seed = selectedByKey.get(rect.id)
    if (!seed) {
      return []
    }
    return [
      {
        ...seed,
        metric: metricOf(seed),
        proportion: metricOf(seed) / maxMetric,
        x: rect.x,
        y: rect.y,
        width: rect.width,
        height: rect.height
      }
    ]
  })

  return {
    tiles,
    totalFiles: all.length,
    omittedFiles: all.length - selected.length,
    totalAdded: all.reduce((sum, seed) => sum + seed.added, 0),
    totalRemoved: all.reduce((sum, seed) => sum + seed.removed, 0),
    totalTouches: all.reduce((sum, seed) => sum + seed.turnCount, 0),
    maxMetric
  }
}
