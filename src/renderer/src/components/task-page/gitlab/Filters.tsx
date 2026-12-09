import type { TaskPageComposerActionsModel } from '../use-task-page-composer-actions'
import { cn } from '@/lib/class-names'
import { useTranslate } from '@/i18n/use-translate'
import { CheckCheck, LoaderCircle } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { RailPageRefreshButton } from '@/components/rail-page/RailPageHeader'
import { RailPageFilterButton, RailPageViews } from '@/components/rail-page/RailPageToolbar'
import {
  getGitLabMRInvolvementFilters,
  getGitLabTodoActionFilters,
  getGitLabTodoStateFilters
} from '@/components/task-page/task-page-localized-options'
import { TaskPageListBands } from '../ListBands'
import { TaskPageRepositoryScope } from '../RepositoryScope'

function FilterChip({
  label,
  active,
  onSelect
}: {
  label: string
  active: boolean
  onSelect: () => void
}): React.JSX.Element {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onSelect}
      className={cn(
        'rounded-md border px-2 py-1 text-xs transition',
        active
          ? 'border-border/50 bg-foreground/90 text-background backdrop-blur-md'
          : 'border-border/50 bg-transparent text-foreground hover:bg-muted/50'
      )}
    >
      {label}
    </button>
  )
}

export function TaskPageGitLabFilters({
  model
}: {
  model: TaskPageComposerActionsModel
}): React.JSX.Element | null {
  const t = useTranslate()
  const {
    gitLabIssueFilters,
    gitLabMRFilters,
    setGitlabFilter,
    gitlabLoading,
    setGitlabRefreshNonce,
    gitlabView,
    setGitlabView,
    gitlabTodos,
    gitlabTodosLoading,
    gitlabTodoState,
    setGitlabTodoState,
    gitlabTodoAction,
    setGitlabTodoAction,
    gitlabTodosPendingCount,
    markingAllGitlabTodos,
    handleMarkAllGitLabTodosDone,
    activeGitlabFilter,
    gitlabMRInvolvement,
    setGitlabMRInvolvement
  } = model
  const actions = (
    <>
      {gitlabView === 'todos' && gitlabTodoState === 'pending' && gitlabTodos.length > 0 ? (
        <Button
          variant="outline"
          size="toolbar"
          onClick={() => void handleMarkAllGitLabTodosDone()}
          disabled={markingAllGitlabTodos || gitlabTodosLoading}
        >
          {markingAllGitlabTodos ? (
            <LoaderCircle className="size-3.5 animate-spin" />
          ) : (
            <CheckCheck className="size-3.5" />
          )}
          {t('auto.components.TaskPage.markAllTodosAsDone', 'Mark all as done')}
        </Button>
      ) : null}
      <RailPageRefreshButton
        label={
          gitlabView === 'todos'
            ? t('auto.components.TaskPage.c679af7ad9', 'Refresh My Todos')
            : t('auto.components.TaskPage.d4c2830063', 'Refresh GitLab work items')
        }
        busy={gitlabLoading || gitlabTodosLoading}
        onRefresh={() => setGitlabRefreshNonce((n) => n + 1)}
      />
    </>
  )
  const controls =
    gitlabView !== 'todos' ? (
      <Popover>
        <PopoverTrigger asChild>
          <RailPageFilterButton
            activeCount={
              Number(activeGitlabFilter !== 'opened') +
              Number(gitlabView === 'mrs' && gitlabMRInvolvement !== null)
            }
          />
        </PopoverTrigger>
        <PopoverContent align="end">
          <div className="flex flex-wrap items-center gap-2 p-2">
            <div className="flex flex-wrap gap-2">
              {(gitlabView === 'issues' ? gitLabIssueFilters : gitLabMRFilters).map(
                ({ id, label }) => (
                  <FilterChip
                    key={id}
                    label={label}
                    active={activeGitlabFilter === id}
                    onSelect={() => {
                      setGitlabFilter(id)
                      setGitlabRefreshNonce((n) => n + 1)
                    }}
                  />
                )
              )}
            </div>
            {gitlabView === 'mrs' ? (
              <>
                <span aria-hidden className="h-4 w-px bg-border/60" />
                <div className="flex flex-wrap gap-2">
                  {getGitLabMRInvolvementFilters().map(({ id, label }) => (
                    <FilterChip
                      key={id ?? 'everyone'}
                      label={label}
                      active={gitlabMRInvolvement === id}
                      onSelect={() => {
                        setGitlabMRInvolvement(id)
                        setGitlabRefreshNonce((n) => n + 1)
                      }}
                    />
                  ))}
                </div>
              </>
            ) : null}
          </div>
        </PopoverContent>
      </Popover>
    ) : (
      <Popover>
        <PopoverTrigger asChild>
          <RailPageFilterButton
            activeCount={Number(gitlabTodoState !== 'pending') + Number(gitlabTodoAction !== null)}
          />
        </PopoverTrigger>
        <PopoverContent align="end">
          <div className="flex flex-col gap-2 p-2">
            <div className="flex flex-wrap gap-2">
              {getGitLabTodoStateFilters().map(({ id, label }) => (
                <FilterChip
                  key={id}
                  label={label}
                  active={gitlabTodoState === id}
                  onSelect={() => setGitlabTodoState(id)}
                />
              ))}
            </div>
            <div className="flex flex-wrap gap-2 border-t border-border/50 pt-2">
              {getGitLabTodoActionFilters().map(({ id, label }) => (
                <FilterChip
                  key={id ?? 'all'}
                  label={label}
                  active={gitlabTodoAction === id}
                  onSelect={() => setGitlabTodoAction(id)}
                />
              ))}
            </div>
          </div>
        </PopoverContent>
      </Popover>
    )
  return (
    <TaskPageListBands
      model={model}
      scope={<TaskPageRepositoryScope model={model} />}
      views={
        <RailPageViews
          label={t('auto.components.TaskPage.11a828abf8', 'GitLab')}
          value={gitlabView}
          onValueChange={setGitlabView}
          onReselect={setGitlabView}
          items={[
            { value: 'issues', label: t('auto.components.TaskPage.gitlabViewIssues', 'Issues') },
            { value: 'mrs', label: t('auto.components.TaskPage.gitlabViewMrs', 'MRs') },
            {
              value: 'todos',
              label: (
                <span className="inline-flex items-center gap-1.5">
                  <span>{t('auto.components.TaskPage.gitlabViewTodos', 'My Todos')}</span>
                  {gitlabTodosPendingCount > 0 ? (
                    <span className="rounded-full bg-muted px-1.5 py-0.5 text-3xs font-medium tabular-nums text-muted-foreground">
                      {gitlabTodosPendingCount > 99 ? '99+' : gitlabTodosPendingCount}
                    </span>
                  ) : null}
                </span>
              )
            }
          ]}
        />
      }
      actions={actions}
      controls={controls}
    />
  )
}
