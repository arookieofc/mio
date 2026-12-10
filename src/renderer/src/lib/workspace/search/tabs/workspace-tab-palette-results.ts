import {
  comparePaletteTabResults,
  isOmniboxPaletteTabFieldAllowed,
  matchPaletteTabDocument,
  preparePaletteTabQuery,
  isPaletteTabQueryRejected
} from '../../../../../../shared/palette-match/tab-match'
import {
  buildOpenTabPaletteResult,
  mapPaletteMatchedTexts,
  NO_TAB_MATCH_RANGES,
  openTabPaletteMatchFields
} from '../palette/open-tab-palette-result'
import { matchWorkspaceTabAgentSnippet } from './workspace-tab-agent-snippet-match'
import { maxAgentActivityAt } from './workspace-tab-agent-metadata'
import type { PaletteTabSearchResult } from '../../../../../../shared/palette-match/palette-surface-search-result'
import {
  createPaletteSearchContext,
  compareEmptyQueryPaletteResults as compareEmptyQueryResults,
  maxValidPaletteActivityTimestamp,
  type PaletteSearchContext
} from '../../../../../../shared/palette-match/palette-ranking'
import type { TerminalAgent } from '../../../../../../shared/agent-status/identity/terminal-agent'
import { getUnifiedTabPaletteExecutionHostId } from '../../ownership/unified-tab-host-ownership'
import type { SearchableWorkspaceTab, WorkspaceTabContentType } from './workspace-tab-search-types'

export type WorkspaceTabPaletteSearchResult = PaletteTabSearchResult & {
  entityId: string
  contentType: WorkspaceTabContentType
  occupantAgent: TerminalAgent | null
  /** Most recent activity for this tab, or null when nothing is known. */
  lastActiveAt: number | null
}

function resolveWorkspaceTabLastActiveAt(entry: SearchableWorkspaceTab): number | null {
  return maxValidPaletteActivityTimestamp([
    maxAgentActivityAt(entry.agentMetadata),
    entry.tab.lastFocusedAt,
    entry.tab.createdAt
  ])
}

function baseResult(
  entry: SearchableWorkspaceTab,
  context: PaletteSearchContext
): WorkspaceTabPaletteSearchResult {
  return {
    ...buildOpenTabPaletteResult(
      entry,
      {
        kind: 'workspace-tab',
        resourceIds: [entry.tab.id],
        executionHostId: getUnifiedTabPaletteExecutionHostId(entry.tab, entry.worktree),
        title: entry.title,
        secondaryText: entry.secondaryText,
        isCurrentTab: entry.isCurrentTab,
        lastActiveAt: resolveWorkspaceTabLastActiveAt(entry),
        position: entry.worktreeSortIndex * 100 + entry.groupSortIndex * 10 + entry.tabSortIndex
      },
      context
    ),
    tabId: entry.tab.id,
    entityId: entry.tab.entityId,
    groupId: entry.tab.groupId,
    contentType: entry.tab.contentType,
    occupantAgent: entry.occupantAgent,
    typeAliasMatches: [],
    isCurrentTab: entry.isCurrentTab
  }
}

function matchEntry(
  entry: SearchableWorkspaceTab,
  query: NonNullable<ReturnType<typeof preparePaletteTabQuery>>,
  context: PaletteSearchContext,
  fieldMode: 'all' | 'omnibox'
): WorkspaceTabPaletteSearchResult | null {
  const unrestrictedMatch = matchPaletteTabDocument(entry.document, query)
  if (!unrestrictedMatch) {
    // Agent-text fallback only recovers otherwise missing rows; it never contributes structured token coverage.
    const snippet = matchWorkspaceTabAgentSnippet(entry.agentMetadata, query)
    if (!snippet) {
      return null
    }
    return {
      ...baseResult(entry, context),
      secondaryText: snippet.text,
      secondaryRanges: snippet.ranges,
      qualityClass: 'fuzzy-evidence',
      rank: snippet.rank
    }
  }

  const match =
    fieldMode !== 'omnibox' ||
    (unrestrictedMatch.worktreeRanges.length === 0 && unrestrictedMatch.repoRanges.length === 0)
      ? unrestrictedMatch
      : matchPaletteTabDocument(entry.document, query, {
          isFieldAllowed: isOmniboxPaletteTabFieldAllowed
        })
  if (!match) {
    return null
  }

  const secondaryText =
    match.secondary !== null
      ? (entry.secondarySearchTexts[match.secondary.index] ?? entry.secondaryText)
      : entry.secondaryText
  const alias =
    match.typeAlias !== null ? (entry.typeSearchAliases ?? [])[match.typeAlias.index] : undefined

  return {
    ...baseResult(entry, context),
    secondaryText,
    secondaryMatches: mapPaletteMatchedTexts(match.secondaryMatches, entry.secondarySearchTexts),
    secondaryRanges: match.secondary?.ranges ?? NO_TAB_MATCH_RANGES,
    // Alias ranges index search-only text; content icons explain hits without row highlighting.
    typeAliasMatch: alias
      ? { text: alias, ranges: match.typeAlias?.ranges ?? NO_TAB_MATCH_RANGES }
      : null,
    typeAliasMatches: mapPaletteMatchedTexts(match.typeAliasMatches, entry.typeSearchAliases ?? []),
    ...openTabPaletteMatchFields(match)
  }
}

export function searchWorkspaceTabs(
  entries: readonly SearchableWorkspaceTab[],
  query: string,
  options: {
    context?: PaletteSearchContext
    fieldMode?: 'all' | 'omnibox'
  } = {}
): WorkspaceTabPaletteSearchResult[] {
  const context = options.context ?? createPaletteSearchContext(Date.now())
  if (isPaletteTabQueryRejected(query)) {
    return []
  }
  const prepared = preparePaletteTabQuery(query)
  if (!prepared) {
    return entries.map((entry) => baseResult(entry, context)).sort(compareEmptyQueryResults)
  }

  const results: WorkspaceTabPaletteSearchResult[] = []
  for (const entry of entries) {
    const result = matchEntry(entry, prepared, context, options.fieldMode ?? 'all')
    if (result) {
      results.push(result)
    }
  }

  return results.sort((left, right) =>
    comparePaletteTabResults(left, right, compareEmptyQueryResults)
  )
}
