import React from 'react'
import { FolderKanban } from 'lucide-react'
import type { GitHubAssignableUser } from '../../../../../shared/github/pull-requests/pull-request-types'
import type { GitHubWorkItem } from '../../../../../shared/github/work-items/work-item-types'
import type { TaskPageGitHubCloseAction } from '@/components/task-page/github/issue-status/task-page-github-status-actions'
import { useTranslate } from '@/i18n/use-translate'
import { GHEditSectionStatusPopover } from './gh-edit-section-status-popover'
import { GHEditSectionAssigneesColumn } from './gh-edit-section-assignees'
import { GHEditSectionLabelsColumn } from './gh-edit-section-labels'
import { GHEditSectionMetadataHeading } from './gh-edit-section-metadata-field'

export function GHEditSectionMetadata({
  layout,
  item,
  localState,
  localLabels,
  localAssignees,
  repoLabels,
  repoAssignees,
  repositoryLabelsUrl,
  attachedWorkspaceLabel,
  isStatePending,
  isAssigneesPending,
  isLabelsPending,
  statusPopoverOpen,
  assigneePopoverOpen,
  labelPopoverOpen,
  duplicatePickerOpen,
  duplicateSearch,
  duplicateError,
  duplicatePickerTitle,
  filteredDuplicateCandidates,
  directDuplicateTarget,
  onStatusOpenChange,
  onAssigneeOpenChange,
  onLabelOpenChange,
  onStateChange,
  onDuplicateSearchChange,
  onDuplicateSearchSubmit,
  onCloseAsDuplicate,
  onBackFromDuplicate,
  onOpenDuplicatePicker,
  onAssigneeToggle,
  onLabelToggle
}: {
  layout: 'top-columns' | 'sidebar'
  item: GitHubWorkItem
  localState: GitHubWorkItem['state']
  localLabels: string[]
  localAssignees: string[]
  repoLabels: { data: string[]; loading: boolean; error: string | null }
  repoAssignees: { data: GitHubAssignableUser[]; loading: boolean; error: string | null }
  repositoryLabelsUrl: string | null
  attachedWorkspaceLabel?: string | null
  isStatePending: boolean
  isAssigneesPending: boolean
  isLabelsPending: boolean
  statusPopoverOpen: boolean
  assigneePopoverOpen: boolean
  labelPopoverOpen: boolean
  duplicatePickerOpen: boolean
  duplicateSearch: string
  duplicateError: string | null
  duplicatePickerTitle: string
  filteredDuplicateCandidates: GitHubWorkItem[]
  directDuplicateTarget: number | null
  onStatusOpenChange: (open: boolean) => void
  onAssigneeOpenChange: (open: boolean) => void
  onLabelOpenChange: (open: boolean) => void
  onStateChange: (newState: 'open' | 'closed', closeAction?: TaskPageGitHubCloseAction) => void
  onDuplicateSearchChange: (value: string) => void
  onDuplicateSearchSubmit: () => void
  onCloseAsDuplicate: (targetIssueNumber: number | string) => void
  onBackFromDuplicate: () => void
  onOpenDuplicatePicker: () => void
  onAssigneeToggle: (login: string) => void
  onLabelToggle: (label: string) => void
}): React.JSX.Element {
  const t = useTranslate()
  const sidebar = layout === 'sidebar'
  const Container = sidebar ? 'div' : 'aside'
  const status = (
    <GHEditSectionStatusPopover
      item={item}
      variant={sidebar ? 'sidebar' : 'column'}
      localState={localState}
      isPending={isStatePending}
      statusPopoverOpen={statusPopoverOpen}
      duplicatePickerOpen={duplicatePickerOpen}
      duplicateSearch={duplicateSearch}
      duplicateError={duplicateError}
      duplicatePickerTitle={duplicatePickerTitle}
      filteredDuplicateCandidates={filteredDuplicateCandidates}
      directDuplicateTarget={directDuplicateTarget}
      onOpenChange={onStatusOpenChange}
      onStateChange={onStateChange}
      onDuplicateSearchChange={onDuplicateSearchChange}
      onDuplicateSearchSubmit={onDuplicateSearchSubmit}
      onCloseAsDuplicate={onCloseAsDuplicate}
      onBackFromDuplicate={onBackFromDuplicate}
      onOpenDuplicatePicker={onOpenDuplicatePicker}
    />
  )
  return (
    <Container
      className={
        sidebar
          ? 'min-w-0 divide-y divide-border [&>section]:py-2.5 [&>section:first-child]:pt-0 [&>section:last-child]:pb-0'
          : 'grid grid-cols-2 gap-x-6 gap-y-5 text-[13px] sm:grid-cols-4'
      }
    >
      <section className="min-w-0">
        <GHEditSectionMetadataHeading
          title={t('auto.components.GitHubItemDialog.00ccdf9b5a', 'Status')}
          sidebar={sidebar}
        >
          {sidebar && status}
        </GHEditSectionMetadataHeading>
        {!sidebar && status}
      </section>
      <GHEditSectionAssigneesColumn
        sidebar={sidebar}
        localAssignees={localAssignees}
        repoAssignees={repoAssignees}
        isPending={isAssigneesPending}
        popoverOpen={assigneePopoverOpen}
        onPopoverOpenChange={onAssigneeOpenChange}
        onToggle={onAssigneeToggle}
      />
      <GHEditSectionLabelsColumn
        sidebar={sidebar}
        localLabels={localLabels}
        repoLabels={repoLabels}
        repositoryLabelsUrl={repositoryLabelsUrl}
        isPending={isLabelsPending}
        popoverOpen={labelPopoverOpen}
        onPopoverOpenChange={onLabelOpenChange}
        onToggle={onLabelToggle}
      />
      {!sidebar && (
        <section className="min-w-0">
          <GHEditSectionMetadataHeading
            title={t('auto.components.GitHubItemDialog.2e4d806c92', 'Workspace')}
            sidebar={false}
          />
          {attachedWorkspaceLabel ? (
            <div className="flex min-w-0 items-center gap-1.5 text-[12px] text-muted-foreground">
              <FolderKanban className="size-3.5 shrink-0" />
              <span className="truncate">{attachedWorkspaceLabel}</span>
            </div>
          ) : (
            <div className="text-[12px] text-muted-foreground">
              {t('auto.components.GitHubItemDialog.886a64b081', 'None yet')}
            </div>
          )}
        </section>
      )}
    </Container>
  )
}
