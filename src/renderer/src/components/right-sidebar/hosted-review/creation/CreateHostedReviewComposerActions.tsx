import { ChevronDown, RefreshCw, type LucideIcon } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { ButtonGroup } from '@/components/ui/button-group'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger
} from '@/components/ui/dropdown-menu'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import type { LocalizedHostedReviewCopy } from '@/i18n/hosted-review-localized-copy'
import { useTranslate } from '@/i18n/use-translate'
import type {
  DropdownActionKind,
  DropdownEntry
} from '../../../../../../shared/source-control/dropdown/source-control-dropdown-item-types'
import { RIGHT_SIDEBAR_PRIMARY_BUTTON_LABEL_CLASS } from '../../right-sidebar-primary-action-layout'
import { getCreateButtonLabel } from './create-hosted-review-button-label'

type CreateHostedReviewComposerActionsProps = {
  copy: LocalizedHostedReviewCopy
  isGitHub: boolean
  reviewIcon: LucideIcon
  draft: boolean
  setDraft: (value: boolean) => void
  createModeLocked: boolean
  stacked: boolean
  isCreating: boolean
  pushBeforeCreate: boolean
  disabled: boolean
  actionTitle: string
  dropdownItems?: DropdownEntry[]
  onCreate: () => void
  onDropdownAction?: (kind: DropdownActionKind) => void
}

export function CreateHostedReviewComposerActions({
  copy,
  isGitHub,
  reviewIcon: ReviewIcon,
  draft,
  setDraft,
  createModeLocked,
  stacked,
  isCreating,
  pushBeforeCreate,
  disabled,
  actionTitle,
  dropdownItems,
  onCreate,
  onDropdownAction
}: CreateHostedReviewComposerActionsProps): React.JSX.Element {
  const t = useTranslate()
  // The primary button submits with the selected stack mode.
  const additionalActions = onDropdownAction
    ? (dropdownItems ?? []).filter((entry) => !isGitHub || entry.kind !== 'create_pr')
    : []
  const hasAdditionalActions = additionalActions.some((entry) => entry.kind !== 'separator')
  const showDropdown = isGitHub || hasAdditionalActions
  const dropdownLabel =
    isGitHub && !hasAdditionalActions
      ? t(
          'auto.components.right.sidebar.CreateHostedReviewComposer.creationOptions',
          'Pull request creation options'
        )
      : t(
          'auto.components.right.sidebar.SourceControl.c5e4175139',
          'More {{value0}} and remote actions',
          { value0: copy.reviewLabel }
        )
  const pushDraft = isGitHub && pushBeforeCreate && draft && !isCreating
  const createLabel = getCreateButtonLabel(
    {
      isCreating,
      pushBeforeCreate: pushBeforeCreate && !pushDraft,
      draft,
      stacked,
      shortLabel: copy.shortLabel
    },
    t
  )
  const primaryLabel = pushDraft
    ? t('auto.components.right.sidebar.CreateHostedReviewComposer.pushDraft', 'Push & {{action}}', {
        action: createLabel
      })
    : createLabel

  return (
    <ButtonGroup className="w-full min-w-0">
      <Button
        type="button"
        size="sm"
        disabled={disabled}
        onClick={onCreate}
        className="min-w-0 flex-1"
        title={isGitHub && !disabled ? primaryLabel : actionTitle}
      >
        {isCreating ? (
          <RefreshCw className="size-3.5 animate-spin" aria-hidden="true" />
        ) : (
          <ReviewIcon className="size-3.5" aria-hidden="true" />
        )}
        <span className={RIGHT_SIDEBAR_PRIMARY_BUTTON_LABEL_CLASS}>{primaryLabel}</span>
      </Button>
      {showDropdown ? (
        <DropdownMenu>
          <Tooltip>
            <TooltipTrigger asChild>
              <DropdownMenuTrigger asChild>
                <Button
                  type="button"
                  size="icon-sm"
                  disabled={isGitHub && !hasAdditionalActions && createModeLocked}
                  aria-label={dropdownLabel}
                >
                  <ChevronDown className="size-3.5" aria-hidden="true" />
                </Button>
              </DropdownMenuTrigger>
            </TooltipTrigger>
            <TooltipContent>{dropdownLabel}</TooltipContent>
          </Tooltip>
          <DropdownMenuContent align="end" className="min-w-[14rem]">
            {isGitHub ? (
              <DropdownMenuRadioGroup
                value={draft ? 'draft' : 'ready'}
                onValueChange={(value) => setDraft(value === 'draft')}
              >
                <DropdownMenuRadioItem value="ready" disabled={createModeLocked} indicator="check">
                  {t(
                    'auto.components.right.sidebar.SourceControl.5acbcedc1a',
                    'Create {{value0}}',
                    {
                      value0: copy.reviewLabel
                    }
                  )}
                </DropdownMenuRadioItem>
                <DropdownMenuRadioItem value="draft" disabled={createModeLocked} indicator="check">
                  {t(
                    'auto.components.right.sidebar.SourceControl.aaf1451654',
                    'Create draft {{value0}}',
                    { value0: copy.reviewLabel }
                  )}
                </DropdownMenuRadioItem>
              </DropdownMenuRadioGroup>
            ) : null}
            {isGitHub && hasAdditionalActions ? <DropdownMenuSeparator /> : null}
            {additionalActions.map((entry, index) =>
              entry.kind === 'separator' ? (
                (!isGitHub || index > 0) && <DropdownMenuSeparator key={entry.id} />
              ) : (
                <DropdownMenuItem
                  key={entry.kind}
                  disabled={entry.disabled}
                  title={entry.title}
                  variant={entry.variant}
                  onSelect={() => onDropdownAction?.(entry.kind)}
                >
                  <span className="flex min-w-0 flex-col">
                    <span>{entry.label}</span>
                    {entry.hint ? (
                      <span className="truncate text-3xs text-muted-foreground">{entry.hint}</span>
                    ) : null}
                  </span>
                </DropdownMenuItem>
              )
            )}
          </DropdownMenuContent>
        </DropdownMenu>
      ) : null}
    </ButtonGroup>
  )
}
