import '../../../../../shared/mio-profiles/constants'
import { MIO_BROWSER_BLANK_URL } from '../../../../../shared/browser/browser-blank-page'
import type {
  BrowserPage,
  BrowserWorkspace
} from '../../../../../shared/browser/workspaces/browser-workspace-types'
import type { Worktree } from '../../../../../shared/worktree/types'
import { isClipboardTextByteLengthOverLimit } from '../../../../../shared/clipboard/clipboard-text'
import { compareBaseSensitivityLocaleText } from '../../../../../shared/i18n/locale-text-collators'
import {
  comparePaletteTabResults,
  isOmniboxPaletteTabFieldAllowed,
  matchPaletteTabDocument,
  preparePaletteTabQuery
} from '../../../../../shared/palette-match/tab-match'
import { buildPaletteTabDocument } from '../../../../../shared/palette-match/tab-document'
import {
  buildOpenTabPaletteResult,
  mapPaletteMatchedTexts,
  NO_TAB_MATCH_RANGES,
  openTabPaletteMatchFields
} from '../../workspace/search/palette/open-tab-palette-result'
import {
  resolveWorktreeBranchLabel,
  resolveWorktreeDisplayName
} from '../../workspace/display/worktree-default-display-name'
import type { ExecutionHostId } from '../../../../../shared/execution-host/execution-host'
import type { MatchRange } from '../../../../../shared/palette-match/normalized-text'
import type { PaletteDocument } from '../../../../../shared/palette-match/palette-document'
import type { PaletteSurfaceSearchResult } from '../../../../../shared/palette-match/palette-surface-search-result'
import {
  createPaletteSearchContext,
  type PaletteSearchContext
} from '../../../../../shared/palette-match/palette-ranking'

export type SearchableBrowserPage = {
  page: BrowserPage
  workspace: BrowserWorkspace
  worktree: Worktree
  repoName: string
  worktreeSortIndex: number
  executionHostId?: ExecutionHostId
  isCurrentPage: boolean
  isCurrentWorktree: boolean
  /** Last time the owning browser workspace was focused; null when never focused. */
  lastActiveAt?: number | null
  lastFocusedAt?: number
  /** Normalized field index, built once per entry rather than per keystroke. */
  document: PaletteDocument
}

export type BrowserPaletteSearchResult = PaletteSurfaceSearchResult & {
  pageId: string
  workspaceId: string
  faviconUrl: string | null
  /** Raw page URL, so callers can dedupe a row against another list of destinations. */
  url: string
  /** Matched formatted/raw URLs with highlight offsets into each `text`; exposes hits beyond the displayed URL. */
  secondaryMatches: PaletteSurfaceSearchResult['secondaryMatches']
  workspaceLabel: string | null
  workspaceRanges: readonly MatchRange[]
  isCurrentPage: boolean
}

export const BROWSER_PALETTE_QUERY_MAX_BYTES = 2 * 1024

export function isBlankBrowserUrl(url: string): boolean {
  return url === 'about:blank' || url === MIO_BROWSER_BLANK_URL
}

export function formatBrowserPaletteUrl(url: string): string {
  if (isBlankBrowserUrl(url)) {
    return 'New Tab'
  }
  try {
    const parsed = new URL(url)
    return `${parsed.host}${parsed.pathname === '/' ? '' : parsed.pathname}${parsed.search}${parsed.hash}`
  } catch {
    return url
  }
}

/** Ordered to match the row: the formatted URL is shown, the raw URL is a fallback. */
export function browserPaletteSecondaryTexts(page: BrowserPage): string[] {
  return [formatBrowserPaletteUrl(page.url), page.url]
}

export function buildSearchableBrowserPageDocument(args: {
  page: BrowserPage
  workspace: BrowserWorkspace
  worktree: Worktree
  repoName: string
}): PaletteDocument {
  return buildPaletteTabDocument({
    id: args.page.id,
    title: args.page.title || formatBrowserPaletteUrl(args.page.url),
    secondaryTexts: browserPaletteSecondaryTexts(args.page),
    worktreeName: resolveWorktreeDisplayName(args.worktree),
    branch: resolveWorktreeBranchLabel(args.worktree),
    repoName: args.repoName,
    // Why conditional on a label: an unlabeled workspace has nothing the row renders.
    workspaceLabel: args.workspace.label ?? ''
  })
}

function compareEmptyQueryResults(
  a: BrowserPaletteSearchResult,
  b: BrowserPaletteSearchResult
): number {
  if (a.isCurrentPage !== b.isCurrentPage) {
    return a.isCurrentPage ? -1 : 1
  }
  if (a.isCurrentWorktree !== b.isCurrentWorktree) {
    return a.isCurrentWorktree ? -1 : 1
  }
  if (a.score !== b.score) {
    return a.score - b.score
  }
  const secondaryCmp = compareBaseSensitivityLocaleText(a.secondaryText, b.secondaryText)
  if (secondaryCmp !== 0) {
    return secondaryCmp
  }
  return compareBaseSensitivityLocaleText(a.title, b.title)
}

function baseResult(
  entry: SearchableBrowserPage,
  context: PaletteSearchContext
): BrowserPaletteSearchResult {
  const formattedUrl = formatBrowserPaletteUrl(entry.page.url)
  return {
    ...buildOpenTabPaletteResult(
      entry,
      {
        kind: 'browser-page',
        resourceIds: [entry.workspace.id, entry.page.id],
        executionHostId: entry.executionHostId ?? entry.worktree.hostId,
        title: entry.page.title || formattedUrl,
        secondaryText: formattedUrl,
        isCurrentTab: entry.isCurrentPage,
        lastActiveAt: entry.lastActiveAt
      },
      context
    ),
    pageId: entry.page.id,
    workspaceId: entry.workspace.id,
    faviconUrl: entry.page.faviconUrl,
    url: entry.page.url,
    workspaceLabel: entry.workspace.label ?? null,
    workspaceRanges: NO_TAB_MATCH_RANGES,
    isCurrentPage: entry.isCurrentPage
  }
}

export function searchBrowserPages(
  entries: readonly SearchableBrowserPage[],
  query: string,
  options: { context?: PaletteSearchContext; fieldMode?: 'all' | 'omnibox' } = {}
): BrowserPaletteSearchResult[] {
  const context = options.context ?? createPaletteSearchContext(Date.now())
  if (isClipboardTextByteLengthOverLimit(query, BROWSER_PALETTE_QUERY_MAX_BYTES)) {
    return []
  }
  const prepared = preparePaletteTabQuery(query)
  if (!prepared) {
    // Do not treat too many tokens as empty input: that branch lists all entries; reject below instead.
    return query.trim()
      ? []
      : entries.map((entry) => baseResult(entry, context)).sort(compareEmptyQueryResults)
  }

  const results: BrowserPaletteSearchResult[] = []
  for (const entry of entries) {
    const match = matchPaletteTabDocument(entry.document, prepared, {
      isFieldAllowed: options.fieldMode === 'omnibox' ? isOmniboxPaletteTabFieldAllowed : undefined
    })
    if (!match) {
      continue
    }
    const base = baseResult(entry, context)
    const secondaryTexts = browserPaletteSecondaryTexts(entry.page)
    results.push({
      ...base,
      secondaryText:
        match.secondary !== null ? secondaryTexts[match.secondary.index] : base.secondaryText,
      secondaryMatches: mapPaletteMatchedTexts(match.secondaryMatches, secondaryTexts),
      workspaceRanges: match.workspaceRanges,
      secondaryRanges: match.secondary?.ranges ?? NO_TAB_MATCH_RANGES,
      ...openTabPaletteMatchFields(match)
    })
  }

  return results.sort((left, right) =>
    comparePaletteTabResults(left, right, compareEmptyQueryResults)
  )
}
