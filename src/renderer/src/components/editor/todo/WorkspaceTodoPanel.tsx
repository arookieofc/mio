import { useMemo, useState } from 'react'
import { ChevronRight, RefreshCw } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from '@/components/ui/collapsible'
import { Input } from '@/components/ui/input'
import { useTranslate } from '@/i18n/use-translate'
import { useAppStore } from '@/store'
import { useExplorerEditorFilePath } from '@/components/right-sidebar/file-explorer/navigation/use-explorer-editor-file-path'
import { normalizeRuntimePathForComparison } from '../../../../../shared/file-access/cross-platform-path'
import type { WorkspacePanelRequest } from '../workspace-panel/workspace-panel-state'
import { mergeWorkspaceTodoDrafts } from './workspace-todo-source'
import { useWorkspaceTodos } from './use-workspace-todos'

const PAGE_SIZE = 150

export default function WorkspaceTodoPanel({ request }: { request: WorkspacePanelRequest }) {
  const t = useTranslate()
  const root = useAppStore(
    (state) => state.getKnownWorktreeById(request.worktreeId, request.hostId)?.path
  )
  return root ? (
    <WorkspaceTodoResults key={root} request={request} root={root} />
  ) : (
    <p className="px-3 py-2 text-xs text-muted-foreground" role="status">
      {t('workspaceTodo.unavailable', 'The workspace location is unavailable.')}
    </p>
  )
}

function WorkspaceTodoResults({ request, root }: { request: WorkspacePanelRequest; root: string }) {
  const t = useTranslate()
  const [currentOnly, setCurrentOnly] = useState(false)
  const [filter, setFilter] = useState('')
  const [limit, setLimit] = useState(PAGE_SIZE)
  const file = useExplorerEditorFilePath(request.worktreeId, root)
  const views = useAppStore((state) => state.openFiles)
  const drafts = useAppStore((state) => state.editorDrafts)
  const { scan, refresh } = useWorkspaceTodos(request, root)
  const files = useMemo(
    () =>
      scan.kind === 'ready' ? mergeWorkspaceTodoDrafts(scan.files, scan.source, views, drafts) : [],
    [scan, views, drafts]
  )
  const path = file === null ? null : normalizeRuntimePathForComparison(file)
  const query = filter.trim().toLowerCase()
  const matches = files
    .filter((group) => !currentOnly || normalizeRuntimePathForComparison(group.path) === path)
    .map((group) => ({
      ...group,
      matches: group.relativePath.toLowerCase().includes(query)
        ? group.matches
        : group.matches.filter((match) => match.text.toLowerCase().includes(query))
    }))
    .filter((group) => group.matches.length > 0)
  const total = matches.reduce((count, group) => count + group.matches.length, 0)
  let remaining = limit
  const rendered: typeof matches = []
  for (const group of matches) {
    if (remaining <= 0) {
      break
    }
    const shown = group.matches.slice(0, remaining)
    remaining -= shown.length
    rendered.push({ ...group, matches: shown })
  }

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="flex shrink-0 flex-wrap items-center gap-2 border-b border-border px-2 py-1">
        <div className="flex items-center gap-1">
          <Button
            size="xs"
            variant={currentOnly ? 'ghost-muted' : 'secondary'}
            aria-pressed={!currentOnly}
            onClick={() => {
              setCurrentOnly(false)
              setLimit(PAGE_SIZE)
            }}
          >
            {t('workspaceTodo.workspace', 'Workspace')}
          </Button>
          <Button
            size="xs"
            variant={currentOnly ? 'secondary' : 'ghost-muted'}
            aria-pressed={currentOnly}
            onClick={() => {
              setCurrentOnly(true)
              setLimit(PAGE_SIZE)
            }}
          >
            {t('workspaceTodo.currentFile', 'Current file')}
          </Button>
        </div>
        <div className="min-w-32 max-w-xs flex-1">
          <Input
            type="search"
            density="compact"
            aria-label={t('workspaceTodo.filter', 'Filter TODOs by file or text')}
            placeholder={t('workspaceTodo.filter', 'Filter TODOs by file or text')}
            value={filter}
            onChange={(event) => {
              setFilter(event.target.value)
              setLimit(PAGE_SIZE)
            }}
          />
        </div>
        <Button
          size="xs"
          variant="ghost-muted"
          disabled={scan.kind === 'pending'}
          onClick={refresh}
        >
          <RefreshCw />
          {t('workspaceTodo.refresh', 'Refresh')}
        </Button>
        {scan.kind === 'ready' && (
          <span className="text-xs text-muted-foreground" role="status">
            {scan.truncated || files.some((group) => group.truncated)
              ? t('workspaceTodo.partial', 'Partial results ({{count}})', { count: total })
              : t('workspaceTodo.count', 'TODOs ({{count}})', { count: total })}
          </span>
        )}
      </div>
      <div
        className="min-h-0 flex-1 overflow-y-auto scrollbar-sleek"
        aria-busy={scan.kind === 'pending'}
      >
        {scan.kind === 'pending' && (
          <p className="px-3 py-2 text-xs text-muted-foreground" role="status">
            {t('workspaceTodo.scanning', 'Scanning for TODOs…')}
          </p>
        )}
        {scan.kind === 'failed' && (
          <p className="break-words px-3 py-2 text-xs text-muted-foreground" role="status">
            {scan.detail ||
              t('workspaceTodo.failed', 'Could not scan for TODOs. Refresh to try again.')}
          </p>
        )}
        {scan.kind === 'ready' && (
          <>
            {total === 0 && (
              <p className="px-3 py-2 text-xs text-muted-foreground">
                {currentOnly && !path
                  ? t('workspaceTodo.noFile', 'Open a file to see its TODOs.')
                  : t('workspaceTodo.empty', 'No matching TODOs found.')}
              </p>
            )}
            <ul className="px-1 py-1">
              {rendered.map((group) => (
                <li key={group.path}>
                  <Collapsible defaultOpen>
                    <CollapsibleTrigger asChild>
                      <Button
                        size="xs"
                        variant="ghost-inset"
                        className="group w-full min-w-0 justify-start"
                      >
                        <ChevronRight className="group-data-[state=open]:rotate-90" />
                        <span className="truncate">{group.relativePath}</span>
                      </Button>
                    </CollapsibleTrigger>
                    <CollapsibleContent>
                      <ul className="ml-4 border-l border-border pl-1">
                        {group.matches.map((match) => (
                          <li key={`${match.line}:${match.column}`}>
                            <Button
                              size="xs"
                              variant="ghost-inset"
                              className="w-full min-w-0 justify-start"
                              onClick={() => scan.source.open(group, match)}
                            >
                              <span className="shrink-0 tabular-nums text-muted-foreground">
                                {match.line}
                              </span>
                              <span className="truncate">{match.text}</span>
                            </Button>
                          </li>
                        ))}
                      </ul>
                    </CollapsibleContent>
                  </Collapsible>
                </li>
              ))}
            </ul>
            {total > limit && (
              <Button
                size="xs"
                variant="ghost-muted"
                className="m-2"
                onClick={() => setLimit((value) => value + PAGE_SIZE)}
              >
                {t('workspaceTodo.more', 'Show more')}
              </Button>
            )}
          </>
        )}
      </div>
    </div>
  )
}
