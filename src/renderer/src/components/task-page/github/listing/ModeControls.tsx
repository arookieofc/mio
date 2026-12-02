import { Bell, CircleDot, FolderKanban, GitPullRequest } from 'lucide-react'
import type { TaskPageComposerActionsModel } from '../../use-task-page-composer-actions'
import { RailPageViews } from '@/components/rail-page/RailPageToolbar'
import { useTranslate } from '@/i18n/use-translate'
import { cn } from '@/lib/class-names'

type Props = { model: TaskPageComposerActionsModel }

const GITHUB_VIEW_ICONS = {
  prs: GitPullRequest,
  issues: CircleDot,
  project: FolderKanban,
  notifications: Bell
}

export function TaskPageGitHubViews({ model }: Props): React.JSX.Element | null {
  const t = useTranslate()
  const {
    githubModeButtons,
    githubMode,
    projectModeVisible,
    activeGithubTaskKind,
    setGithubMode,
    setTaskResumeState,
    handleSelectGithubTaskKind
  } = model
  const selectMode = (mode: (typeof githubModeButtons)[number]['id']): void => {
    if (mode === 'notifications') {
      // Resume state only persists items/project so older hosts keep parsing it.
      setGithubMode('notifications')
      return
    }
    if (mode === 'project') {
      setGithubMode('project')
      setTaskResumeState({ githubMode: 'project' })
      return
    }
    setGithubMode('items')
    setTaskResumeState({ githubMode: 'items' })
    handleSelectGithubTaskKind(mode)
  }
  const views = githubModeButtons
    .filter(({ id }) => id !== 'project' || projectModeVisible)
    .map(({ id, label }) => {
      const Icon = GITHUB_VIEW_ICONS[id]
      const isListView = id === 'issues' || id === 'prs'
      return {
        value: id,
        separatorBefore: id === 'project' || (id === 'notifications' && !projectModeVisible),
        label: (
          <span className="inline-flex items-center gap-1 @min-3xl/rail-page:gap-1.5">
            <Icon
              aria-hidden
              className={cn('size-3.5', isListView && '@max-md/rail-page:hidden')}
            />
            {id === 'prs' ? (
              <>
                <span className="@max-3xl/rail-page:sr-only">
                  {t('auto.components.TaskPage.backToPullRequests', 'Pull requests')}
                </span>
                <span aria-hidden className="@min-3xl/rail-page:hidden">
                  {label}
                </span>
              </>
            ) : (
              label
            )}
          </span>
        )
      }
    })

  return (
    <div className="flex shrink-0 @max-3xl/rail-page:[&>[data-slot=toggle-group]]:gap-2">
      <RailPageViews
        label={t('auto.components.TaskPage.acef77f7ca', 'GitHub')}
        value={githubMode === 'items' ? activeGithubTaskKind : githubMode}
        onValueChange={selectMode}
        onReselect={selectMode}
        items={views}
      />
    </div>
  )
}
