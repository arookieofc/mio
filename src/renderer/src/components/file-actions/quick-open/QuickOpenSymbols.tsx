import { useEffect, useState } from 'react'
import { CodeXml } from 'lucide-react'
import type {
  OpenIdeaProjectSymbol,
  OpenIdeaSymbolSearchResult
} from '../../../../../shared/rpc-contract/editor/openidea-params'
import { resolveRuntimePath } from '../../../../../shared/file-access/cross-platform-path'
import { CommandItem } from '@/components/ui/command'
import { useTranslate } from '@/i18n/use-translate'
import { RuntimeRpcCallError } from '@/runtime/rpc/calls/runtime-rpc-result'
import { callRuntimeRpc } from '@/runtime/rpc/calls/runtime-rpc-call'
import { getRuntimeEnvironmentRevision } from '@/runtime/rpc/environment-revisions/runtime-environment-revision'
import { toRuntimeWorktreeSelector } from '@/runtime/rpc/targets/runtime-worktree-selector'
import { useWorktreesForRepo } from '@/store/slices/worktrees/listing/use-worktree-catalog'
import { useFileListWorktree } from '@/store/workspaces/selection/use-selected-worktree'
import {
  captureFileExplorerOperationGuard,
  useFileListOperationOwner
} from '@/components/right-sidebar/file-explorer/navigation/file-explorer-operation-owner'
import type { FileExplorerOperationOwner } from '@/components/right-sidebar/file-explorer/tree/file-explorer-types'
import { getNestedWorktreeExcludePaths, isNestedWorktreePath } from './quick-open-nested-worktrees'

type Props = {
  worktreeId: string
  root: string
  query: string
  opening: boolean
  onSelect: (symbol: OpenIdeaProjectSymbol, assertCurrent: () => void) => void
}

export function QuickOpenSymbols(props: Props) {
  const t = useTranslate()
  const owner = useFileListOperationOwner(props.worktreeId)
  const query = props.query.trim()
  let message
  if (
    owner.kind === 'ssh' ||
    (owner.kind === 'runtime' && owner.executionHostId.startsWith('ssh:'))
  ) {
    message = t(
      'quickOpen.symbolsSshUnavailable',
      'Symbol search requires an Orca runtime on the SSH host.'
    )
  } else if (!query) {
    message = t('quickOpen.typeSymbol', 'Type a symbol name to search this workspace.')
  } else if (query.length > 256) {
    message = t('quickOpen.symbolQueryTooLong', 'Use up to 256 characters for a symbol search.')
  }
  if (message) {
    return (
      <div role="status" className="py-6 text-center text-sm text-muted-foreground">
        {message}
      </div>
    )
  }
  return (
    <SymbolMatches
      key={JSON.stringify([owner, props.root, props.worktreeId, query])}
      {...props}
      query={query}
      owner={owner}
    />
  )
}

function SymbolMatches({
  worktreeId,
  root,
  query,
  opening,
  onSelect,
  owner
}: Props & { owner: FileExplorerOperationOwner }) {
  const t = useTranslate()
  const [result, setResult] = useState<
    (OpenIdeaSymbolSearchResult & { assertCurrent: () => void }) | null
  >(null)
  const [error, setError] = useState('')
  const tree = useFileListWorktree(worktreeId)
  const trees = useWorktreesForRepo(tree?.repoId ?? null)
  const excludes = getNestedWorktreeExcludePaths(worktreeId, root, trees)
  useEffect(() => {
    const controller = new AbortController()
    let timer: ReturnType<typeof setTimeout>
    let guard: ReturnType<typeof captureFileExplorerOperationGuard> | undefined
    async function search() {
      try {
        if (!guard) {
          guard = captureFileExplorerOperationGuard(worktreeId, owner)
        }
        const { target } = guard.assertCurrent()
        const revision =
          target.kind === 'environment'
            ? getRuntimeEnvironmentRevision(target.environmentId)
            : undefined
        const reply = await callRuntimeRpc<OpenIdeaSymbolSearchResult>(
          target,
          'editor.projectSymbols',
          { worktree: toRuntimeWorktreeSelector(worktreeId), query },
          { wake: false, signal: controller.signal, expectedEnvironmentPairingRevision: revision }
        )
        if (!controller.signal.aborted) {
          guard.assertCurrent()
          setResult({ ...reply, assertCurrent: guard.assertCurrent })
          if (reply.indexing) {
            timer = setTimeout(() => void search(), 1000)
          }
        }
      } catch (reason) {
        if (!controller.signal.aborted) {
          setError(
            reason instanceof RuntimeRpcCallError && reason.code === 'method_not_found'
              ? t(
                  'quickOpen.symbolRuntimeUpdate',
                  'Update the workspace runtime to search project symbols.'
                )
              : reason instanceof Error
                ? reason.message
                : String(reason)
          )
        }
      }
    }
    timer = setTimeout(() => void search(), 150)
    return () => {
      clearTimeout(timer)
      controller.abort()
    }
  }, [owner, query, worktreeId, t])
  if (error) {
    return (
      <div role="alert" className="px-3 py-2 text-sm text-destructive">
        {error}
      </div>
    )
  }
  if (!result) {
    return (
      <div role="status" className="px-3 py-2 text-center text-xs text-muted-foreground">
        {t('quickOpen.searchingSymbols', 'Searching symbols…')}
      </div>
    )
  }
  const symbols = result.symbols.filter(({ relativePath }) => {
    const path = resolveRuntimePath(root, relativePath)
    return !excludes.some((nestedRoot) => isNestedWorktreePath(nestedRoot, path))
  })
  let status
  if (result.indexing) {
    status = t('quickOpen.indexingSymbols', 'Indexing workspace…')
  } else if (result.truncated) {
    status = t(
      'quickOpen.moreMatchesAvailable',
      'More matches may be available. Refine your search to narrow the results.'
    )
  } else if (!symbols.length) {
    status = t('quickOpen.noSymbols', 'No matching symbols.')
  }
  return (
    <>
      {symbols.map((symbol) => {
        const id = JSON.stringify([
          symbol.relativePath,
          symbol.line,
          symbol.column,
          symbol.kind,
          symbol.name
        ])
        return (
          <CommandItem
            selection="palette"
            className="min-w-0"
            key={id}
            value={id}
            disabled={opening}
            onSelect={() => onSelect(symbol, result.assertCurrent)}
          >
            <CodeXml aria-hidden="true" className="size-3.5 shrink-0 text-muted-foreground" />
            <span className="truncate font-mono">{symbol.name}</span>
            <span className="shrink-0 text-xs text-muted-foreground">{symbol.kind}</span>
            {symbol.container && (
              <span className="truncate text-muted-foreground">{symbol.container}</span>
            )}
            <span className="ml-auto truncate font-mono text-xs text-muted-foreground" dir="auto">
              {symbol.relativePath}:{symbol.line}
            </span>
          </CommandItem>
        )
      })}
      {status && (
        <div role="status" className="px-3 py-2 text-center text-xs text-muted-foreground">
          {status}
        </div>
      )}
      {symbols.length > 0 && (
        <span className="sr-only" role="status">
          {t('quickOpen.symbolResultCount', 'Search results ({{count}})', {
            count: symbols.length
          })}
        </span>
      )}
    </>
  )
}
