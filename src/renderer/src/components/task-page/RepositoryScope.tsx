import type { TaskPageComposerActionsModel } from './use-task-page-composer-actions'
import TaskProjectSourceCombobox from '@/components/task-page/source-selection/task-project-source-combobox'
import { normalizeTaskRepoSelection } from '../../../../shared/work-items/task-repo-selection'
import { toast } from 'sonner'
import { useTranslate } from '@/i18n/use-translate'
import { cn } from '@/lib/class-names'
import { TextTooltip } from '@/components/ui/tooltip'

type Props = { model: TaskPageComposerActionsModel }

export function TaskPageRepositoryScope({ model }: Props): React.JSX.Element {
  const t = useTranslate()
  const {
    updateSettings,
    eligibleRepos,
    repoSelection,
    setRepoSelection,
    taskPickerGroups,
    taskPickerRepos,
    getTaskPickerRepoHostLabel,
    taskSource,
    taskSourceContextSummary
  } = model
  return (
    <TextTooltip text={taskSourceContextSummary.title}>
      <div
        className={cn(
          'min-w-0 max-w-[220px] shrink',
          taskSource === 'github' && '@max-[40rem]/rail-page:min-w-7'
        )}
      >
        <TaskProjectSourceCombobox
          groups={taskPickerGroups}
          compactOnNarrow={taskSource === 'github'}
          selected={repoSelection}
          getRepoHostLabel={getTaskPickerRepoHostLabel}
          onChange={(next) => {
            const normalized = normalizeTaskRepoSelection(eligibleRepos, next)
            setRepoSelection(normalized)
            void updateSettings({
              defaultRepoSelection: [...normalized]
            }).catch(() => {
              toast.error(
                t('auto.components.TaskPage.dfd72673e7', 'Failed to save project selection.')
              )
            })
          }}
          onSelectAll={() => {
            const allIds = new Set(taskPickerRepos.map((r) => r.id))
            setRepoSelection(allIds)
            void updateSettings({
              defaultRepoSelection: null
            }).catch(() => {
              toast.error(
                t('auto.components.TaskPage.dfd72673e7', 'Failed to save project selection.')
              )
            })
          }}
          triggerClassName="h-7"
        />
      </div>
    </TextTooltip>
  )
}
