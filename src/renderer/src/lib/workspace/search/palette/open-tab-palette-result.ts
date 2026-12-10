import type { MatchRange } from '../../../../../../shared/palette-match/normalized-text'
import {
  encodePaletteIdentity,
  preparePaletteActivity,
  type PaletteSearchContext
} from '../../../../../../shared/palette-match/palette-ranking'
import type { PaletteSurfaceSearchResult } from '../../../../../../shared/palette-match/palette-surface-search-result'
import type {
  PaletteTabIndexedMatch,
  PaletteTabMatch
} from '../../../../../../shared/palette-match/tab-match'
import type { Worktree } from '../../../../../../shared/worktree/types'
import {
  resolveWorktreeBranchLabel,
  resolveWorktreeDisplayName
} from '../../display/worktree-default-display-name'

export const NO_TAB_MATCH_RANGES: readonly MatchRange[] = []

type OpenTabPaletteSeed = Pick<
  PaletteSurfaceSearchResult,
  'executionHostId' | 'title' | 'secondaryText' | 'lastActiveAt'
> & {
  kind: 'browser-page' | 'simulator-tab' | 'workspace-tab'
  resourceIds: readonly string[]
  isCurrentTab: boolean
  position?: number
}

export function buildOpenTabPaletteResult(
  entry: {
    worktree: Worktree
    repoName: string
    worktreeSortIndex: number
    isCurrentWorktree: boolean
  },
  seed: OpenTabPaletteSeed,
  context: PaletteSearchContext
): PaletteSurfaceSearchResult & { lastActiveAt: number | null } {
  const { kind, resourceIds, executionHostId, isCurrentTab, title, secondaryText } = seed
  const { worktree, repoName, worktreeSortIndex, isCurrentWorktree } = entry
  const activity = preparePaletteActivity(seed.lastActiveAt, context)
  const position = seed.position ?? worktreeSortIndex * 100
  return {
    ...(executionHostId ? { executionHostId } : {}),
    paletteIdentity: encodePaletteIdentity([
      kind,
      executionHostId ?? '',
      worktree.id,
      ...resourceIds
    ]),
    worktreeId: worktree.id,
    title,
    secondaryText,
    secondaryMatches: [],
    repoName,
    worktreeName: resolveWorktreeDisplayName(worktree),
    branchName: resolveWorktreeBranchLabel(worktree),
    titleRanges: NO_TAB_MATCH_RANGES,
    secondaryRanges: NO_TAB_MATCH_RANGES,
    repoRanges: NO_TAB_MATCH_RANGES,
    worktreeRanges: NO_TAB_MATCH_RANGES,
    branchRanges: NO_TAB_MATCH_RANGES,
    isCurrentWorktree,
    score: position - (isCurrentTab ? 4000 : isCurrentWorktree ? 1000 : 0),
    qualityClass: null,
    rank: null,
    lastActiveAt: activity.timestamp || null,
    activity
  }
}

export function openTabPaletteMatchFields(match: PaletteTabMatch) {
  const { titleRanges, repoRanges, worktreeRanges, branchRanges, qualityClass, rank } = match
  return { titleRanges, repoRanges, worktreeRanges, branchRanges, qualityClass, rank }
}

export function mapPaletteMatchedTexts(
  matches: readonly PaletteTabIndexedMatch[],
  texts: readonly string[]
) {
  return matches.map(({ index, ranges }) => ({ text: texts[index] ?? '', ranges }))
}
