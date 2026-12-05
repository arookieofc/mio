import React from 'react'
import { LoaderCircle } from 'lucide-react'

import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { cn } from '@/lib/class-names'
import { LinearPriorityIcon } from '@/components/task-page/linear/issues/linear-priority-icon'
import { getLinearPriorityLabel } from '@/components/task-page/task-page-localized-options'
import type { Translate } from '@/i18n/use-translate'
import { translateUnassignedLabel } from '@/i18n/unassigned-label'
import {
  LINEAR_EDIT_MENU_ITEM_CLASS,
  LINEAR_EDIT_MENU_ITEM_WITH_ICON_CLASS,
  LINEAR_ESTIMATE_PRESETS
} from '@/components/task-page/linear/item-drawer/linear-item-drawer-edit-controls'
import type { LinearIssueEditController } from '@/components/task-page/linear/item-drawer/linear-item-drawer-edit-controller'

type EditMenuProps = { controller: LinearIssueEditController; t: Translate }

export function LinearStateEditMenu({ controller, t }: EditMenuProps): React.JSX.Element {
  const { states, currentStateId, handleStateChange } = controller
  return states.error ? (
    <div className="px-2 py-3 text-center text-[12px] text-destructive">{states.error}</div>
  ) : states.loading ? (
    <div className="flex items-center gap-2 px-2 py-3 text-[12px] text-muted-foreground">
      <LoaderCircle className="size-3 animate-spin" />
      {t('auto.components.LinearItemDrawer.59b6cd3706', 'Loading states')}
    </div>
  ) : states.data.length > 0 ? (
    <div>
      {states.data.map((state) => (
        <button
          key={state.id}
          type="button"
          onClick={() => handleStateChange(state.id)}
          className={cn(
            LINEAR_EDIT_MENU_ITEM_WITH_ICON_CLASS,
            currentStateId === state.id && 'bg-accent/50'
          )}
        >
          <span
            className="inline-block size-2 rounded-full"
            style={{ backgroundColor: state.color }}
          />
          {state.name}
        </button>
      ))}
    </div>
  ) : (
    <div className="px-2 py-3 text-center text-[12px] text-muted-foreground">
      {t('auto.components.LinearItemDrawer.780ea6ed89', 'No states found')}
    </div>
  )
}

export function LinearPriorityEditMenu({ controller }: EditMenuProps): React.JSX.Element {
  const { localPriority, handlePriorityChange } = controller
  return (
    <>
      {[0, 1, 2, 3, 4].map((priority) => (
        <button
          key={priority}
          type="button"
          onClick={() => handlePriorityChange(String(priority))}
          className={cn(
            LINEAR_EDIT_MENU_ITEM_WITH_ICON_CLASS,
            localPriority === priority && 'bg-accent/50'
          )}
        >
          <LinearPriorityIcon priority={priority} />
          {getLinearPriorityLabel(priority)}
        </button>
      ))}
    </>
  )
}

export function LinearAssigneeEditMenu({ controller, t }: EditMenuProps): React.JSX.Element {
  const { members, localAssignee, handleAssigneeChange } = controller
  return (
    <div>
      <button
        type="button"
        onClick={() => handleAssigneeChange('__unassign__')}
        className={cn(LINEAR_EDIT_MENU_ITEM_CLASS, !localAssignee && 'bg-accent/50')}
      >
        {translateUnassignedLabel()}
      </button>
      {members.error ? (
        <div className="px-2 py-3 text-center text-[12px] text-destructive">{members.error}</div>
      ) : members.loading ? (
        <div className="flex items-center gap-2 px-2 py-3 text-[12px] text-muted-foreground">
          <LoaderCircle className="size-3 animate-spin" />
          {t('auto.components.LinearItemDrawer.b2376d0179', 'Loading members')}
        </div>
      ) : (
        members.data.map((member) => (
          <button
            key={member.id}
            type="button"
            onClick={() => handleAssigneeChange(member.id)}
            className={cn(
              LINEAR_EDIT_MENU_ITEM_CLASS,
              localAssignee?.id === member.id && 'bg-accent/50'
            )}
          >
            {member.displayName}
          </button>
        ))
      )}
    </div>
  )
}

export function LinearEstimateEditMenu({ controller, t }: EditMenuProps): React.JSX.Element {
  const {
    estimatePending,
    localEstimate,
    handleEstimateChange,
    estimateInput,
    setEstimateInput,
    handleEstimateSubmit
  } = controller
  return (
    <div className="space-y-3">
      <div className="grid grid-cols-5 gap-1.5">
        {LINEAR_ESTIMATE_PRESETS.map((estimate) => (
          <button
            key={estimate}
            type="button"
            onClick={() => handleEstimateChange(estimate)}
            className={cn(
              'flex h-8 items-center justify-center rounded-md border border-border text-sm hover:bg-accent',
              localEstimate === estimate && 'border-primary bg-accent text-foreground'
            )}
          >
            {estimate}
          </button>
        ))}
      </div>
      <Input
        value={estimateInput}
        onChange={(event) => setEstimateInput(event.target.value)}
        onKeyDown={(event) => {
          if (event.key === 'Enter') {
            event.preventDefault()
            handleEstimateSubmit()
          }
        }}
        inputMode="numeric"
        placeholder={t('auto.components.LinearItemDrawer.fbb90300e2', 'Custom estimate')}
        className="h-8 text-sm"
      />
      <div className="flex items-center justify-between gap-2">
        <Button type="button" variant="ghost" size="sm" onClick={() => handleEstimateChange(null)}>
          {t('auto.components.LinearItemDrawer.ceeb8c6153', 'Clear')}
        </Button>
        <Button type="button" size="sm" onClick={handleEstimateSubmit} disabled={estimatePending}>
          {estimatePending ? <LoaderCircle className="size-3.5 animate-spin" /> : null}
          {t('auto.components.LinearItemDrawer.b5675b0694', 'Save')}
        </Button>
      </div>
    </div>
  )
}

export function LinearLabelsEditMenu({ controller, t }: EditMenuProps): React.JSX.Element {
  const { labels, localLabelIds, handleLabelToggle, checkIcon } = controller
  return labels.error ? (
    <div className="px-2 py-3 text-center text-[12px] text-destructive">{labels.error}</div>
  ) : labels.loading ? (
    <div className="flex items-center gap-2 px-2 py-3 text-[12px] text-muted-foreground">
      <LoaderCircle className="size-3 animate-spin" />
      {t('auto.components.LinearItemDrawer.cddd9b04a7', 'Loading labels')}
    </div>
  ) : labels.data.length > 0 ? (
    <div>
      {labels.data.map((label) => (
        <button
          key={label.id}
          type="button"
          onClick={() => handleLabelToggle(label.id)}
          className={LINEAR_EDIT_MENU_ITEM_WITH_ICON_CLASS}
        >
          <span
            className={cn(
              'flex size-3.5 items-center justify-center rounded-sm border',
              localLabelIds.includes(label.id)
                ? 'border-primary bg-primary text-primary-foreground'
                : 'border-input'
            )}
          >
            {localLabelIds.includes(label.id) && checkIcon}
          </span>
          <span
            className="inline-block size-2 rounded-full"
            style={{ backgroundColor: label.color }}
          />
          {label.name}
        </button>
      ))}
    </div>
  ) : (
    <div className="px-2 py-3 text-center text-[12px] text-muted-foreground">
      {t('auto.components.LinearItemDrawer.367f828482', 'No labels found')}
    </div>
  )
}
