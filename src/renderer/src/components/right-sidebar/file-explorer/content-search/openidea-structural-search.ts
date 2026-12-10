import { toLf } from '../../../../../../shared/editor/saving/editor-end-of-line'
import type { SearchResult } from '../../../../../../shared/file-search/code-search-types'
import { resolveRuntimePath } from '../../../../../../shared/file-access/cross-platform-path'
import type {
  OpenIdeaStructuralFile,
  OpenIdeaStructuralOperation,
  OpenIdeaStructuralResult
} from '../../../../../../shared/rpc-contract/editor/openidea-structural'
import {
  captureDrafts,
  assertDraftsCurrent,
  changed
} from '../../../editor/codemirror/openidea-workspace-drafts'
import { sendOpenIdeaDocument } from '../../../editor/codemirror/openidea-document-rpc'
import type { OpenIdeaSearchScope } from './openidea-search-owner'

export async function searchWorkspaceStructure(
  scope: OpenIdeaSearchScope,
  operation: Omit<Extract<OpenIdeaStructuralOperation, { kind: 'search' }>, 'drafts'>,
  signal: AbortSignal
) {
  const { workspace, pairingRevision, worktree } = scope
  const drafts = captureDrafts(workspace)
  const pins: { relativePath: string; handle: string; version: number }[] = []
  const base = { target: workspace.target, worktree, pairingRevision }
  try {
    if (drafts.size > 256) {
      throw new Error('Too many open drafts for one structural search.')
    }
    for (const { relativePath, text } of drafts.values()) {
      signal.throwIfAborted()
      scope.assertCurrent()
      const opened = await sendOpenIdeaDocument(
        { ...base, relativePath },
        { kind: 'open', text: toLf(text) }
      )
      if (opened.kind !== 'opened') {
        throw new Error(changed)
      }
      pins.push({ relativePath, handle: opened.handle, version: opened.version })
    }
    assertDraftsCurrent(workspace, drafts)
    const reply = await scope.request<OpenIdeaStructuralResult>(
      'editor.structuralSearch',
      {
        expectedRoot: workspace.root,
        operation: {
          ...operation,
          drafts: pins.map(({ handle, version }) => ({ handle, version }))
        }
      },
      signal
    )
    assertDraftsCurrent(workspace, drafts)
    return reply
  } finally {
    await Promise.allSettled(
      pins.map(({ relativePath, handle }) =>
        sendOpenIdeaDocument({ ...base, relativePath }, { kind: 'close', handle })
      )
    )
  }
}

export function projectStructuralMatches(
  root: string,
  files: OpenIdeaStructuralFile[],
  truncated: boolean
): SearchResult {
  return {
    files: files.map(({ relativePath, matches }) => ({
      filePath: resolveRuntimePath(root, relativePath),
      relativePath,
      matches: matches.map(({ range: { start, end }, lineText, displayOffset }) => {
        const displayStart = start.col - displayOffset
        const length =
          start.line === end.line ? end.col - start.col : lineText.length - displayStart
        return {
          line: start.line + 1,
          column: start.col + 1,
          matchLength: Math.max(0, length),
          lineContent: lineText,
          displayColumn: displayStart + 1,
          displayMatchLength: Math.max(0, Math.min(length, lineText.length - displayStart))
        }
      })
    })),
    totalMatches: files.reduce((count, file) => count + file.matches.length, 0),
    truncated
  }
}
