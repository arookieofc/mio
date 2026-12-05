import { useId, useState, type Ref } from 'react'
import { ChevronDown, RefreshCw } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import {
  GitGraphCommitActionControls,
  GitGraphCommitConfirmStrip
} from '@/components/editor/git-graph/git-graph-commit-action-controls'
import { GitGraphFilter } from '@/components/editor/git-graph/git-graph-filter'
import { GitGraphHistoryController } from '@/components/editor/git-graph/git-graph-history-controller'
import { GitGraphModel } from '@/components/editor/git-graph/git-graph-model'
import { loadMoreInView } from '@/components/editor/git-graph/git-graph-viewport-paging'
import {
  gitGraphFilterSupported,
  useGitGraphHistory
} from '@/components/editor/git-graph/use-git-graph-history'
import { cn } from '@/lib/class-names'
import { useTranslate } from '@/i18n/use-translate'
import { useGitCommitActionsSupport } from '@/runtime/source-control/git/git-commit-actions-capability'
import type { ExecutionHostId } from '../../../../../../shared/execution-host/execution-host'
import { GitHistoryList, type GitHistoryListActions } from '../sync/git-history-list'

type GitGraphOwner = {
  worktreeId: string
  executionHostId: ExecutionHostId
  actions: Pick<
    GitHistoryListActions,
    'onOpenCommit' | 'onLoadCommitFiles' | 'onOpenCommitFile' | 'onCommitAction'
  >
}

export function SourceControlGitGraph({
  collapsed,
  active,
  embedded,
  onToggle,
  disclosureRef,
  ...owner
}: GitGraphOwner & {
  collapsed: boolean
  active: boolean
  embedded: boolean
  onToggle: () => void
  disclosureRef?: Ref<HTMLButtonElement>
}) {
  const t = useTranslate()
  const bodyId = useId()
  return (
    <section
      className={cn(
        'flex min-h-0 shrink-0 flex-col border-t border-border bg-sidebar',
        !collapsed && (embedded ? 'h-64' : 'h-[42%]')
      )}
    >
      <Button
        ref={disclosureRef}
        type="button"
        variant="ghost"
        size="xs"
        className="mx-1 my-1 min-h-6 shrink-0 justify-start"
        aria-expanded={!collapsed}
        aria-controls={bodyId}
        onClick={onToggle}
      >
        <ChevronDown
          aria-hidden="true"
          className={cn('size-3.5 text-muted-foreground', collapsed && '-rotate-90')}
        />
        <span className="font-semibold">{t('gitGraph.title', 'Git Graph')}</span>
      </Button>
      <div id={bodyId} hidden={collapsed} className="min-h-0 flex-1">
        {!collapsed && active ? <SourceControlGitGraphHistory {...owner} /> : null}
      </div>
    </section>
  )
}

function SourceControlGitGraphHistory({ worktreeId, executionHostId, actions }: GitGraphOwner) {
  const t = useTranslate()
  const [controller] = useState(() => new GitGraphHistoryController(worktreeId, executionHostId))
  const [model] = useState(() => new GitGraphModel())
  const history = useGitGraphHistory(worktreeId, controller)
  const { result, loading, error, scope } = history
  const support = useGitCommitActionsSupport(scope?.target ?? null, executionHostId)
  const { rows, maxWidth } = model.update(result)
  const refreshLabel = t('gitGraph.refresh', 'Refresh commits')

  return (
    <div className="flex h-full min-h-0 flex-col">
      <div className="flex shrink-0 items-center justify-between gap-1 px-3 pb-1">
        <GitGraphFilter
          worktreeId={worktreeId}
          executionHostId={executionHostId}
          filter={history.filter}
          supported={gitGraphFilterSupported(result)}
          onChange={history.changeFilter}
        />
        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              type="button"
              variant="ghost"
              size="icon-xs"
              aria-label={refreshLabel}
              disabled={loading}
              onClick={() => void history.refresh()}
            >
              <RefreshCw className="size-3.5" />
            </Button>
          </TooltipTrigger>
          <TooltipContent>{refreshLabel}</TooltipContent>
        </Tooltip>
      </div>
      <GitGraphCommitConfirmStrip controller={controller.actions} />
      <div className="min-h-0 flex-1">
        {result?.items.length ? (
          <GitHistoryList
            {...actions}
            result={result}
            viewModels={rows}
            height="100%"
            graphScale={Math.min(1, 80 / maxWidth)}
            refreshing={loading}
            loadMoreError={error}
            onLoadMore={result.hasMore ? () => void history.loadMore() : undefined}
            onLoadMoreInView={() => loadMoreInView(controller, result)}
            renderCommitActions={(item) => (
              <GitGraphCommitActionControls
                item={item}
                controller={controller.actions}
                support={support}
                menu
              />
            )}
          />
        ) : (
          <p
            role="status"
            className={cn('px-3 py-2 text-xs text-muted-foreground', error && 'text-destructive')}
          >
            {error ??
              (!scope
                ? t('gitGraph.loadFailed', 'Failed to load Git history')
                : loading || !result
                  ? t(
                      'auto.components.right.sidebar.SourceControl.scopeLoadingCommits',
                      'Loading commits…'
                    )
                  : t('gitGraph.noCommits', 'No commits yet'))}
          </p>
        )}
      </div>
    </div>
  )
}
