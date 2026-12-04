import React from 'react'
import {
  ArrowRight,
  Check,
  ChevronDown,
  ChevronLeft,
  CircleDashed,
  CircleDot,
  Copy,
  ExternalLink,
  FolderKanban,
  Plus,
  RefreshCw
} from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { ButtonGroup } from '@/components/ui/button-group'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger
} from '@/components/ui/dropdown-menu'
import { TextTooltip, Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { cn } from '@/lib/class-names'
import { parseGitHubItemRepository as parseOwnerRepoFromItemUrl } from '../../../../../shared/github/work-items/work-item-target'
import { formatRelativeTime } from '@/components/github/work-item-state-presentation'
import { Trans } from 'react-i18next'
import { i18n } from '@/i18n/i18n'
import { useIntlLocale, useTranslate } from '@/i18n/use-translate'
import type { GitHubWorkItem } from '../../../../../shared/github/work-items/work-item-types'
import { WorkItemIssueSourceIndicator } from './work-item-issue-source-indicator'
import { openAppHttpLink } from '@/lib/browser/navigation/app-http-link-open'

export function GitHubItemDialogIssueHeader({
  workItem,
  refreshTask,
  refreshing,
  canRefreshTask,
  refreshUnsupported,
  backLabel,
  onClose,
  linkCopied,
  setLinkCopyButtonRef,
  handleCopyWorkItemLink,
  issueAttachedWorkspace,
  handleOpenOrUseIssueWorkspace,
  onUse,
  localState,
  effectiveRepoId,
  repoPath,
  issueAttachedWorkspaceLabel
}: {
  refreshTask?: () => Promise<void>
  refreshing: boolean
  canRefreshTask: boolean
  refreshUnsupported: boolean
  workItem: GitHubWorkItem
  backLabel: string
  onClose: () => void
  linkCopied: boolean
  setLinkCopyButtonRef: (node: HTMLButtonElement | null) => void
  handleCopyWorkItemLink: () => Promise<void>
  issueAttachedWorkspace: object | null
  handleOpenOrUseIssueWorkspace: (item: GitHubWorkItem) => void
  onUse: (item: GitHubWorkItem) => void
  localState: GitHubWorkItem['state']
  effectiveRepoId: string | null
  repoPath: string | null
  issueAttachedWorkspaceLabel: string | null
}): React.JSX.Element {
  const t = useTranslate()
  const intlLocale = useIntlLocale()
  const ownerRepo = parseOwnerRepoFromItemUrl(workItem.url)
  const isClosed = localState === 'closed'
  const StateIcon = isClosed ? CircleDashed : CircleDot

  return (
    <header className="@container/issue-header flex-none border-b border-border bg-background">
      <div className="flex items-center gap-3 border-b border-border bg-muted/30 px-4 py-2 @lg/issue-header:px-6">
        <div className="flex min-w-0 flex-1 items-center gap-2 text-sm text-muted-foreground">
          <Button
            type="button"
            variant="ghost-muted"
            size="toolbar"
            onClick={onClose}
            className="-ml-2 min-w-0 shrink"
            aria-label={backLabel}
          >
            <ChevronLeft aria-hidden="true" />
            <span className="truncate">{backLabel}</span>
          </Button>
          {ownerRepo ? (
            <>
              <span aria-hidden="true" className="text-muted-foreground">
                ·
              </span>
              <TextTooltip text={`${ownerRepo.owner}/${ownerRepo.repo}`}>
                <span className="truncate">
                  {ownerRepo.owner}
                  <span className="mx-1">/</span>
                  <span className="font-medium text-foreground">{ownerRepo.repo}</span>
                </span>
              </TextTooltip>
            </>
          ) : null}
        </div>
        <div className="flex shrink-0 items-center gap-1 text-muted-foreground">
          {refreshTask ? (
            <Tooltip>
              <TooltipTrigger asChild>
                {/* A disabled button gets no pointer events; the span keeps its reason reachable. */}
                <span className="inline-flex">
                  <Button
                    type="button"
                    variant="ghost"
                    size="icon-sm"
                    disabled={!canRefreshTask || refreshing}
                    onClick={() => void refreshTask()}
                    aria-label={t('auto.components.GitHubItemDialog.refreshTask', 'Refresh task')}
                  >
                    <RefreshCw
                      aria-hidden="true"
                      className={cn(refreshing && 'motion-safe:animate-spin')}
                    />
                  </Button>
                </span>
              </TooltipTrigger>
              <TooltipContent side="bottom" sideOffset={6}>
                {refreshUnsupported
                  ? t(
                      'auto.components.GitHubItemDialog.refreshTaskUnsupported',
                      'Update Orca on this server to refresh tasks here.'
                    )
                  : t('auto.components.GitHubItemDialog.refreshTask', 'Refresh task')}
              </TooltipContent>
            </Tooltip>
          ) : null}
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                ref={setLinkCopyButtonRef}
                type="button"
                variant="ghost"
                size="icon-sm"
                onClick={() => void handleCopyWorkItemLink()}
                aria-label={t('auto.components.GitHubItemDialog.c43fe79ee0', 'Copy GitHub link')}
              >
                {linkCopied ? (
                  <Check aria-hidden="true" className="text-status-success" />
                ) : (
                  <Copy aria-hidden="true" />
                )}
              </Button>
            </TooltipTrigger>
            <TooltipContent side="bottom" sideOffset={6}>
              {linkCopied
                ? t('auto.components.GitHubItemDialog.038b3d39b1', 'Copied')
                : t('auto.components.GitHubItemDialog.c43fe79ee0', 'Copy GitHub link')}
            </TooltipContent>
          </Tooltip>
          <Tooltip>
            <TooltipTrigger asChild>
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                onClick={(event) => openAppHttpLink(workItem.url, { event })}
                aria-label={t('auto.components.GitHubItemDialog.3fdf777817', 'Open on GitHub')}
              >
                <ExternalLink aria-hidden="true" />
              </Button>
            </TooltipTrigger>
            <TooltipContent side="bottom" sideOffset={6}>
              {t('auto.components.GitHubItemDialog.3fdf777817', 'Open on GitHub')}
            </TooltipContent>
          </Tooltip>
        </div>
      </div>

      <div className="grid items-start gap-x-6 gap-y-3 px-4 py-4 @lg/issue-header:px-6 @2xl/issue-header:grid-cols-[minmax(0,1fr)_auto]">
        <h1 className="min-w-0 wrap-anywhere text-2xl leading-tight font-semibold @2xl/issue-header:text-3xl">
          {workItem.title}{' '}
          <span className="font-normal whitespace-nowrap text-muted-foreground">
            #{workItem.number}
          </span>
        </h1>
        <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-1.5 text-sm text-muted-foreground">
          <Badge variant={isClosed ? 'secondary' : 'outline'}>
            <StateIcon
              aria-hidden="true"
              className={isClosed ? 'text-muted-foreground' : 'text-status-success'}
            />
            {isClosed
              ? t('auto.components.GitHubItemDialog.ab050dffec', 'Closed')
              : t('auto.components.GitHubItemDialog.dc1ca081a8', 'Open')}
          </Badge>
          <span className="min-w-0 wrap-anywhere">
            <Trans
              i18n={i18n}
              defaults={t(
                'auto.components.GitHubItemDialog.authorOpenedThisIssue',
                '<author/> opened this issue'
              )}
              components={{
                author: (
                  <span className="font-semibold text-foreground">
                    {workItem.author ?? t('auto.components.GitHubItemDialog.773ff70035', 'unknown')}
                  </span>
                )
              }}
            />{' '}
            {t('auto.components.GitHubItemDialog.middotUpdatedRelativeTime', '· updated {{time}}', {
              time: formatRelativeTime(workItem.updatedAt, intlLocale)
            })}
          </span>
          <WorkItemIssueSourceIndicator
            url={workItem.url}
            repoId={effectiveRepoId}
            repoPath={repoPath}
          />
        </div>
        <div className="flex min-w-0 flex-col items-start gap-1.5 @2xl/issue-header:col-start-2 @2xl/issue-header:row-span-2 @2xl/issue-header:row-start-1 @2xl/issue-header:items-end">
          {issueAttachedWorkspace ? (
            <DropdownMenu modal={false}>
              <ButtonGroup>
                <Button
                  type="button"
                  size="sm"
                  onClick={() => handleOpenOrUseIssueWorkspace(workItem)}
                  aria-label={t(
                    'auto.components.GitHubItemDialog.84855fedd0',
                    'Open workspace attached to issue'
                  )}
                >
                  {t('auto.components.GitHubItemDialog.726db41722', 'Open workspace')}
                  <ArrowRight aria-hidden="true" className="size-3.5" />
                </Button>
                <DropdownMenuTrigger asChild>
                  <Button
                    type="button"
                    size="icon-sm"
                    aria-label={t(
                      'auto.components.GitHubItemDialog.fe6ff12dc2',
                      'More issue workspace actions'
                    )}
                  >
                    <ChevronDown aria-hidden="true" className="size-3.5" />
                  </Button>
                </DropdownMenuTrigger>
              </ButtonGroup>
              <DropdownMenuContent align="end">
                <DropdownMenuItem onSelect={() => onUse(workItem)}>
                  <Plus aria-hidden="true" />
                  {t('auto.components.GitHubItemDialog.36182aa57f', 'Start new workspace')}
                </DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu>
          ) : (
            <Button
              type="button"
              size="sm"
              onClick={() => onUse(workItem)}
              aria-label={t('auto.components.GitHubItemDialog.0ab4664a8b', 'Start workspace')}
            >
              {t('auto.components.GitHubItemDialog.0ab4664a8b', 'Start workspace')}
              <ArrowRight aria-hidden="true" className="size-3.5" />
            </Button>
          )}
          {issueAttachedWorkspaceLabel ? (
            <span className="inline-flex min-w-0 max-w-64 items-center gap-1.5 text-xs text-muted-foreground">
              <FolderKanban aria-hidden="true" className="size-3.5 shrink-0" />
              <span className="wrap-anywhere">{issueAttachedWorkspaceLabel}</span>
            </span>
          ) : null}
        </div>
      </div>
    </header>
  )
}
