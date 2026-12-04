import React, { useId } from 'react'
import {
  AlertTriangle,
  ArrowLeft,
  Building2,
  KanbanSquare,
  Map as MapIcon,
  PanelsTopLeft,
  Pin,
  PinOff,
  Table as TableIcon,
  UserRound
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import { LoadingSpinner } from '@/components/ui/LoadingSpinner'
import { TextTooltip, Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { GhAuthErrorHelp } from '../auth-errors/GhAuthErrorHelp'
import { projectViewErrorMessage } from '../auth-errors/project-view-error-copy'
import { useTranslate } from '@/i18n/use-translate'
import {
  isRenderableProjectViewLayout,
  type GitHubProjectViewSummary
} from '../../../../../shared/github/projects/project-types'
import {
  githubProjectHost,
  type GitHubProjectIdentity
} from '../../../../../shared/github/projects/project-identity'
import { isDefaultGitHubHost } from '../../../../../shared/github/repositories/repository-identity-key'
import type { GitHubProjectViewError } from '../../../../../shared/github/projects/project-result-types'

const pickerRowClass = 'h-auto min-h-11 min-w-0 justify-start text-left'
const pickerWarningClass =
  'border-b border-status-warning-border bg-status-warning-background px-3 py-2 text-xs text-status-warning-foreground'

export function ProjectPickerSection({
  label,
  children
}: {
  label: string
  children: React.ReactNode
}): React.JSX.Element {
  const labelId = useId()
  return (
    <section aria-labelledby={labelId} className="px-1 py-1.5">
      <h3
        id={labelId}
        className="px-2 pb-1 text-2xs font-semibold uppercase tracking-wider text-muted-foreground"
      >
        {label}
      </h3>
      {children}
    </section>
  )
}

export function ProjectPickerStatus({
  children,
  loading = false
}: {
  children: React.ReactNode
  loading?: boolean
}): React.JSX.Element {
  return (
    <div
      role="status"
      className="flex min-h-24 items-center justify-center gap-2 px-3 py-4 text-center text-xs text-muted-foreground"
    >
      {loading ? <LoadingSpinner className="size-3.5" /> : null}
      {children}
    </div>
  )
}

export function ProjectPickerRow({
  project,
  title,
  onClick,
  onPin,
  onRemovePin
}: {
  project: GitHubProjectIdentity
  title?: string
  onClick: () => void | Promise<void>
  onPin?: () => void
  onRemovePin?: () => void
}): React.JSX.Element {
  const t = useTranslate()
  const host = githubProjectHost(project.host)
  const owner = isDefaultGitHubHost(host) ? project.owner : `${project.owner} · ${host}`
  const OwnerIcon = project.ownerType === 'organization' ? Building2 : UserRound
  const ownerScope =
    project.ownerType === 'organization'
      ? t('projectViews.picker.organizationOwner', 'Organization')
      : t('projectViews.picker.personalOwner', 'Personal')
  const projectNumber = `#${project.number}`
  const name = title?.trim() || projectNumber
  const pinAction = onRemovePin ?? onPin
  const pinLabel = onRemovePin
    ? t('auto.components.github.project.ProjectPicker.5009ffc2f3', 'Remove pin')
    : t('auto.components.github.project.ProjectPicker.8ab5447c64', 'Pin')
  return (
    <div className="flex items-center">
      <Button
        type="button"
        variant="ghost-inset"
        size="menu"
        onClick={() => void onClick()}
        className={`${pickerRowClass} flex-1`}
      >
        <PanelsTopLeft aria-hidden="true" className="text-muted-foreground" />
        <span className="min-w-0 flex-1">
          <TextTooltip text={name}>
            <span className="block truncate text-sm">{name}</span>
          </TextTooltip>
          <span className="flex items-center gap-1 text-xs font-normal text-muted-foreground">
            <OwnerIcon aria-hidden="true" className="size-3" />
            <span className="sr-only">{ownerScope}</span>
            <TextTooltip text={owner}>
              <span className="truncate">{owner}</span>
            </TextTooltip>
          </span>
        </span>
        {name !== projectNumber ? (
          <span className="shrink-0 text-xs font-normal text-muted-foreground">
            {projectNumber}
          </span>
        ) : null}
      </Button>
      {pinAction ? (
        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              type="button"
              variant="ghost-inset"
              size="icon-sm"
              aria-label={pinLabel}
              onClick={pinAction}
            >
              {onRemovePin ? (
                <PinOff aria-hidden="true" className="size-3.5 text-muted-foreground" />
              ) : (
                <Pin aria-hidden="true" className="size-3.5 text-muted-foreground" />
              )}
            </Button>
          </TooltipTrigger>
          <TooltipContent side="top" sideOffset={4}>
            {pinLabel}
          </TooltipContent>
        </Tooltip>
      ) : null}
    </div>
  )
}

export function ProjectViewPickStep({
  loading,
  views,
  onPick,
  onBack
}: {
  loading: boolean
  views: GitHubProjectViewSummary[]
  onPick: (view: GitHubProjectViewSummary) => void | Promise<void>
  onBack: () => void
}): React.JSX.Element {
  const t = useTranslate()
  const backLabel = t('projectViews.picker.backToProjects', 'Back to projects')
  return (
    <div className="flex max-h-(--radix-popover-content-available-height) flex-col">
      <div className="flex shrink-0 items-center gap-2 border-b border-border px-2 py-2">
        <Tooltip>
          <TooltipTrigger asChild>
            <Button
              type="button"
              autoFocus
              size="icon-sm"
              variant="ghost-muted"
              aria-label={backLabel}
              onClick={onBack}
            >
              <ArrowLeft aria-hidden="true" />
            </Button>
          </TooltipTrigger>
          <TooltipContent side="top" sideOffset={4}>
            {backLabel}
          </TooltipContent>
        </Tooltip>
        <h3 className="text-sm font-medium">
          {t('auto.components.github.project.ProjectPicker.9bf55fa1e8', 'Choose a view')}
        </h3>
      </div>
      <div className="max-h-[340px] min-h-0 overflow-y-auto p-1 scrollbar-sleek">
        {loading ? (
          <ProjectPickerStatus loading>
            {t('auto.components.github.project.ProjectPicker.72a05c04a6', 'Loading views…')}
          </ProjectPickerStatus>
        ) : views.length === 0 ? (
          <ProjectPickerStatus>
            {t('auto.components.github.project.ProjectPicker.9b36829267', 'No views found.')}
          </ProjectPickerStatus>
        ) : (
          views.map((view) => <ProjectViewPickerRow key={view.id} view={view} onPick={onPick} />)
        )}
      </div>
    </div>
  )
}

function ProjectViewPickerRow({
  view,
  onPick
}: {
  view: GitHubProjectViewSummary
  onPick: (view: GitHubProjectViewSummary) => void | Promise<void>
}): React.JSX.Element {
  const t = useTranslate()
  const supported = isRenderableProjectViewLayout(view.layout)
  const [Icon, layoutLabel] =
    view.layout === 'TABLE_LAYOUT'
      ? [TableIcon, t('projectViews.layout.table', 'Table')]
      : view.layout === 'ROADMAP_LAYOUT'
        ? [MapIcon, t('projectViews.layout.roadmap', 'Roadmap')]
        : view.layout === 'BOARD_LAYOUT'
          ? [KanbanSquare, t('projectViews.layout.board', 'Board')]
          : [
              PanelsTopLeft,
              t('auto.components.github.project.ProjectPickerPanels.9fe1ac868c', 'Unsupported')
            ]
  return (
    <Button
      type="button"
      variant="ghost-inset"
      size="menu"
      disabled={!supported}
      onClick={() => void onPick(view)}
      className={`${pickerRowClass} w-full`}
    >
      <Icon aria-hidden="true" className="text-muted-foreground" />
      <span className="min-w-0">
        <TextTooltip text={view.name}>
          <span className="block truncate text-sm">{view.name}</span>
        </TextTooltip>
        <span className="block text-xs font-normal text-muted-foreground">{layoutLabel}</span>
      </span>
    </Button>
  )
}

export function ProjectPickerPartialFailures({
  failures
}: {
  failures: { owner: string; message: string }[]
}): React.JSX.Element {
  const t = useTranslate()
  const summary =
    failures.length === 1 && failures[0].owner !== '*'
      ? t('projectViews.picker.ownerLoadFailed', "Couldn't load projects from {{owner}}.", {
          owner: failures[0].owner
        })
      : t(
          'projectViews.picker.organizationsLoadFailed',
          "Some organizations didn't load ({{failureCount}}).",
          { failureCount: failures.length }
        )
  const detail = failures
    .map(
      (failure) =>
        `${failure.owner === '*' ? t('projectViews.picker.organizations', 'Organizations') : failure.owner}: ${failure.message}`
    )
    .join('\n')
  return (
    <TextTooltip text={detail}>
      <div role="status" className={`${pickerWarningClass} flex items-start gap-1.5`}>
        <AlertTriangle aria-hidden="true" className="mt-0.5 size-3 shrink-0" />
        <span>{summary}</span>
      </div>
    </TextTooltip>
  )
}

export function ProjectPickerError({
  error,
  host
}: {
  error: GitHubProjectViewError
  host: string | undefined
}): React.JSX.Element {
  const t = useTranslate()
  if (error.type === 'auth_required' || error.type === 'scope_missing') {
    return (
      <GhAuthErrorHelp
        error={error as GitHubProjectViewError & { type: 'auth_required' | 'scope_missing' }}
        variant="banner"
        host={host}
      />
    )
  }
  return (
    <div role="alert" className={pickerWarningClass}>
      {projectViewErrorMessage(error, { host }, t)}
    </div>
  )
}
