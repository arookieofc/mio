import React, { useId } from 'react'
import { CircleDot, FileText, GitPullRequest, Lock, MoveRight } from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuTrigger
} from '@/components/ui/dropdown-menu'
import { TextTooltip, Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { cn } from '@/lib/class-names'
import { type Translate, useTranslate } from '@/i18n/use-translate'
import type { ProjectBoardColumn } from '../../../../../shared/github/projects/project-board-columns'
import type {
  GitHubProjectRow,
  GitHubProjectRowItemType
} from '../../../../../shared/github/projects/project-types'
import { ProjectLabelChip, ProjectUserChip } from '../cells/ProjectCellValueEditors'

type Props = {
  row: GitHubProjectRow
  destinationColumns: readonly ProjectBoardColumn[]
  onOpenDialog?: () => void
  onMove?: (column: ProjectBoardColumn) => void
  onDragStart: (event: React.DragEvent<HTMLLIElement>) => void
}

export default function ProjectBoardCard({
  row,
  destinationColumns,
  onOpenDialog,
  onMove,
  onDragStart
}: Props): React.JSX.Element {
  const t = useTranslate()
  const referenceId = useId()
  const restricted = row.itemType === 'REDACTED'
  const { title, number, repository, labels, assignees } = row.content
  const { Icon, label } = cardKind(row.itemType, t)
  const canOpen = !restricted && row.itemType !== 'DRAFT_ISSUE' && onOpenDialog !== undefined
  const canMove = !restricted && onMove !== undefined && destinationColumns.length > 0
  const hasReference = number != null || Boolean(repository)

  return (
    <li
      tabIndex={-1}
      data-board-row-id={row.id}
      draggable={canMove}
      onDragStart={canMove ? onDragStart : undefined}
      className={cn(
        'flex shrink-0 flex-col gap-2 rounded-md border border-border bg-card p-2.5 text-card-foreground shadow-xs focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none',
        canMove && 'cursor-grab active:cursor-grabbing'
      )}
    >
      <div className="flex items-start gap-2">
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
            <Icon aria-hidden="true" className="size-3.5 shrink-0" />
            <span className="min-w-0 wrap-anywhere">{label}</span>
          </div>
          {canOpen ? (
            <Button
              type="button"
              variant="ghost-inset"
              size="inlineInherit"
              onClick={onOpenDialog}
              aria-describedby={hasReference ? referenceId : undefined}
              className="mt-0.5 block min-h-6 w-full text-left wrap-anywhere whitespace-normal pointer-coarse:min-h-11"
            >
              <span className="text-sm leading-snug">{title}</span>
            </Button>
          ) : restricted ? null : (
            <div className="mt-0.5 text-sm leading-snug font-medium wrap-anywhere">{title}</div>
          )}
        </div>
        {canMove ? (
          <MoveCardMenu title={title} destinationColumns={destinationColumns} onMove={onMove} />
        ) : null}
      </div>
      {!restricted && (hasReference || assignees.length > 0) ? (
        <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-1 text-xs text-muted-foreground">
          {hasReference ? (
            <div id={referenceId} className="min-w-0 wrap-anywhere">
              {number != null ? (
                <span className="whitespace-nowrap tabular-nums">#{number}</span>
              ) : null}
              {number != null && repository ? ' ' : null}
              {repository}
            </div>
          ) : null}
          {assignees.length > 0 ? (
            <div
              role="img"
              aria-label={t('projectBoardCard.assignees', 'Assigned to {{users}}', {
                users: assignees.map((user) => user.login).join(', ')
              })}
              className="ms-auto flex flex-wrap items-center gap-0.5 [&_img]:pointer-events-none"
            >
              {assignees.map((user) => (
                <TextTooltip key={user.login} text={user.login}>
                  <span aria-hidden="true">
                    <ProjectUserChip user={user} />
                  </span>
                </TextTooltip>
              ))}
            </div>
          ) : null}
        </div>
      ) : null}
      {!restricted && labels.length > 0 ? (
        <div className="flex flex-wrap gap-1 wrap-anywhere [&>span]:max-w-full">
          {labels.map((projectLabel) => (
            <ProjectLabelChip key={projectLabel.name} label={projectLabel} />
          ))}
        </div>
      ) : null}
    </li>
  )
}

function cardKind(itemType: GitHubProjectRowItemType, t: Translate) {
  switch (itemType) {
    case 'ISSUE':
      return { Icon: CircleDot, label: t('projectBoardCard.issue', 'Issue') }
    case 'PULL_REQUEST':
      return { Icon: GitPullRequest, label: t('projectBoardCard.pullRequest', 'Pull request') }
    case 'DRAFT_ISSUE':
      return { Icon: FileText, label: t('projectBoardCard.draftIssue', 'Draft issue') }
    case 'REDACTED':
      return { Icon: Lock, label: t('projectBoardCard.restrictedItem', 'Restricted item') }
  }
}

function MoveCardMenu({
  title,
  destinationColumns,
  onMove
}: Pick<Props, 'destinationColumns'> & {
  title: string
  onMove: NonNullable<Props['onMove']>
}): React.JSX.Element {
  const t = useTranslate()
  const label = t('projectBoardCard.moveToColumn', 'Move to column')
  return (
    <DropdownMenu>
      <Tooltip>
        <TooltipTrigger asChild>
          <DropdownMenuTrigger asChild>
            <Button
              type="button"
              variant="ghost-muted-disclosure"
              size="icon-sm"
              data-board-move-trigger=""
              aria-label={t('projectBoardCard.moveItem', 'Move {{title}} to another column', {
                title
              })}
              className="pointer-coarse:size-11"
            >
              <MoveRight aria-hidden="true" />
            </Button>
          </DropdownMenuTrigger>
        </TooltipTrigger>
        <TooltipContent>{label}</TooltipContent>
      </Tooltip>
      <DropdownMenuContent align="end" className="max-w-64">
        <DropdownMenuLabel>{label}</DropdownMenuLabel>
        {destinationColumns.map((column) => (
          <DropdownMenuItem
            key={column.key}
            className="wrap-anywhere"
            onSelect={() => onMove(column)}
          >
            {column.label}
          </DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
