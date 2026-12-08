import type { ExecutionHostId } from '../execution-host/execution-host'
import type { PaletteResultQualityClass } from './match-quality'
import type { MatchRange } from './normalized-text'
import type { PaletteDocumentRank } from './palette-document'
import type { PaletteActivityRank } from './palette-ranking'

type PaletteMatchedText = { text: string; ranges: readonly MatchRange[] }

export type PaletteSurfaceSearchResult = {
  /** Worktree ids collide across hosts; activation must not resolve by id alone. */
  executionHostId?: ExecutionHostId
  paletteIdentity: string
  worktreeId: string
  title: string
  secondaryText: string
  secondaryMatches: readonly PaletteMatchedText[]
  repoName: string
  worktreeName: string
  branchName: string
  titleRanges: readonly MatchRange[]
  secondaryRanges: readonly MatchRange[]
  repoRanges: readonly MatchRange[]
  worktreeRanges: readonly MatchRange[]
  branchRanges: readonly MatchRange[]
  isCurrentWorktree: boolean
  score: number
  qualityClass: PaletteResultQualityClass | null
  rank: PaletteDocumentRank | null
  lastActiveAt?: number | null
  activity: PaletteActivityRank
}

export type PaletteTabSearchResult = PaletteSurfaceSearchResult & {
  tabId: string
  groupId: string
  typeAliasMatch?: PaletteMatchedText | null
  typeAliasMatches: readonly PaletteMatchedText[]
  isCurrentTab: boolean
}
