import { useState } from 'react'
import { useTranslate } from '@/i18n/use-translate'
import type {
  MagpieGroupRuleAddInput,
  MagpieModelSummary,
  MagpieRoutingGroup,
  MagpieRoutingGroupDetail
} from '../../../../../shared/magpie/magpie-types'
import { Badge } from '../../ui/badge'
import { Button } from '../../ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from '../../ui/dialog'
import { SettingsGroup } from '../section-layout/SettingsGroup'
import { MagpieGroupEditorDialog, type MagpieGroupEditorState } from './MagpieGroupEditorDialog'

type MagpieGroupsCardProps = {
  groups: MagpieRoutingGroup[] | null
  hiddenGroupIds: string[]
  catalogModels: MagpieModelSummary[]
  loading: boolean
  error: string | null
  busyKey: string | null
  onFetchDetail: (id: string) => Promise<MagpieRoutingGroupDetail>
  onCreateGroup: (args: {
    name: string
    models: string[]
    routing?: string
    stays?: string
  }) => Promise<boolean>
  onUpdateGroup: (args: {
    id: string
    name?: string
    models?: string[]
    routing?: string
    stays?: string
    note?: string
  }) => Promise<boolean>
  onDeleteGroup: (id: string) => Promise<boolean>
  onRestoreGroup: (id: string) => Promise<boolean>
  onAddRule: (input: MagpieGroupRuleAddInput) => Promise<MagpieRoutingGroupDetail | null>
  onDeleteRule: (groupId: string, index: number) => Promise<MagpieRoutingGroupDetail | null>
  onMoveRule: (
    groupId: string,
    from: number,
    to: number
  ) => Promise<MagpieRoutingGroupDetail | null>
}

export function MagpieGroupsCard({
  groups,
  hiddenGroupIds,
  catalogModels,
  loading,
  error,
  busyKey,
  onFetchDetail,
  onCreateGroup,
  onUpdateGroup,
  onDeleteGroup,
  onRestoreGroup,
  onAddRule,
  onDeleteRule,
  onMoveRule
}: MagpieGroupsCardProps): React.JSX.Element {
  const t = useTranslate()
  const [editorState, setEditorState] = useState<MagpieGroupEditorState>({ mode: 'closed' })
  const [deleteTarget, setDeleteTarget] = useState<MagpieRoutingGroup | null>(null)

  return (
    <SettingsGroup
      title={t('settings.magpie.groups.title', 'Routing groups')}
      description={t(
        'settings.magpie.groups.description',
        'Smart and ordered routing groups with member readiness reported by the Magpie CLI.'
      )}
      wrapAction
      action={
        <div className="flex flex-wrap items-center gap-2">
          {groups ? (
            <Badge variant="secondary">
              {t('settings.magpie.groups.count', '{{count}} groups', { count: groups.length })}
            </Badge>
          ) : null}
          <Button
            size="sm"
            variant="default"
            disabled={busyKey !== null}
            onClick={() => setEditorState({ mode: 'create' })}
          >
            {t('settings.magpie.groups.newButton', 'New group')}
          </Button>
        </div>
      }
    >
      <div className="space-y-3 py-3 text-xs">
        {error ? (
          <p role="alert" className="text-destructive">
            {error}
          </p>
        ) : loading && !groups ? (
          <p className="text-muted-foreground">
            {t('settings.magpie.groups.loading', 'Loading routing groups...')}
          </p>
        ) : !groups || groups.length === 0 ? (
          <p className="text-muted-foreground">
            {t('settings.magpie.groups.empty', 'No routing groups reported by Magpie.')}
          </p>
        ) : (
          <div className="scrollbar-sleek max-h-96 divide-y divide-border/50 overflow-y-auto pr-1">
            {groups.map((group) => (
              <div key={group.id} className="space-y-1.5 py-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="min-w-0">
                    <div className="truncate text-xs font-medium">{group.name}</div>
                    <div className="truncate font-mono text-2xs text-muted-foreground">
                      {group.id}
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {group.strategy ? <Badge variant="default">{group.strategy}</Badge> : null}
                    {group.rules !== null ? (
                      <Badge variant="outline">
                        {t('settings.magpie.groups.rulesCount', '{{count}} rules', {
                          count: group.rules
                        })}
                      </Badge>
                    ) : null}
                    <Badge variant={group.readyMembers > 0 ? 'secondary' : 'outline'}>
                      {t('settings.magpie.groups.readiness', '{{ready}}/{{total}} ready', {
                        ready: group.readyMembers,
                        total: group.totalMembers
                      })}
                    </Badge>
                    <Button
                      size="xs"
                      variant="ghost"
                      disabled={busyKey !== null}
                      onClick={() => setEditorState({ mode: 'edit', group })}
                    >
                      {t('settings.magpie.groups.editButton', 'Edit')}
                    </Button>
                    <Button
                      size="xs"
                      variant="ghost"
                      disabled={busyKey !== null}
                      onClick={() => setDeleteTarget(group)}
                    >
                      {group.id.startsWith('auto/')
                        ? t('settings.magpie.groups.hideButton', 'Hide')
                        : t('settings.magpie.groups.removeButton', 'Remove')}
                    </Button>
                  </div>
                </div>
                {group.activeAgents.length > 0 ? (
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-muted-foreground">
                      {t('settings.magpie.groups.activeAgents', 'Active:')}
                    </span>
                    {group.activeAgents.map((agent) => (
                      <Badge key={agent} variant="secondary">
                        {agent}
                      </Badge>
                    ))}
                  </div>
                ) : null}
                {group.members.length > 0 ? (
                  <div className="flex flex-wrap gap-1">
                    {group.members.map((member) => (
                      <span
                        key={`${group.id}:${member.id}`}
                        title={member.note ?? member.id}
                        className={
                          member.available
                            ? 'rounded border border-border/60 bg-background/50 px-1.5 py-0.5 font-mono text-3xs'
                            : 'rounded border border-border/40 bg-muted/40 px-1.5 py-0.5 font-mono text-3xs text-muted-foreground line-through decoration-border'
                        }
                      >
                        {member.id}
                      </span>
                    ))}
                  </div>
                ) : null}
              </div>
            ))}
          </div>
        )}

        {hiddenGroupIds.length > 0 ? (
          <div className="flex flex-wrap items-center gap-1.5 border-t border-border/50 pt-2 text-2xs text-muted-foreground">
            <span>{t('settings.magpie.groups.hiddenLabel', 'Hidden auto groups:')}</span>
            {hiddenGroupIds.map((hiddenId) => (
              <Button
                key={hiddenId}
                size="xs"
                variant="outline"
                disabled={busyKey !== null}
                onClick={() => void onRestoreGroup(hiddenId)}
              >
                {t('settings.magpie.groups.restoreGroup', 'Restore {{id}}', { id: hiddenId })}
              </Button>
            ))}
          </div>
        ) : null}
      </div>

      <MagpieGroupEditorDialog
        state={editorState}
        catalogModels={catalogModels}
        busy={busyKey !== null}
        onClose={() => setEditorState({ mode: 'closed' })}
        onFetchDetail={onFetchDetail}
        onCreateGroup={onCreateGroup}
        onUpdateGroup={onUpdateGroup}
        onAddRule={onAddRule}
        onDeleteRule={onDeleteRule}
        onMoveRule={onMoveRule}
      />

      <Dialog
        open={deleteTarget !== null}
        onOpenChange={(open) => {
          if (!open) {
            setDeleteTarget(null)
          }
        }}
      >
        <DialogContent
          size="confirm"
          initialFocus="cancel"
          busy={deleteTarget !== null && busyKey === `delete:${deleteTarget.id}`}
          showCloseButton={false}
        >
          <DialogHeader>
            <DialogTitle>
              {deleteTarget?.id.startsWith('auto/')
                ? t('settings.magpie.groups.hideTitle', 'Hide auto routing group?')
                : t('settings.magpie.groups.deleteTitle', 'Remove routing group?')}
            </DialogTitle>
            <DialogDescription>
              {deleteTarget
                ? deleteTarget.id.startsWith('auto/')
                  ? t(
                      'settings.magpie.groups.hideDescription',
                      'Hide {{name}} ({{id}}). You can restore hidden auto-detected groups anytime.',
                      { name: deleteTarget.name, id: deleteTarget.id }
                    )
                  : t(
                      'settings.magpie.groups.deleteDescription',
                      'Remove {{name}} ({{id}}) and its routing rules.',
                      { name: deleteTarget.name, id: deleteTarget.id }
                    )
                : ''}
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button
              type="button"
              variant="ghost"
              size="sm"
              disabled={busyKey !== null}
              onClick={() => setDeleteTarget(null)}
            >
              {t('components.ui.dialog.cancel', 'Cancel')}
            </Button>
            <Button
              type="button"
              variant="destructive"
              size="sm"
              disabled={!deleteTarget || busyKey !== null}
              onClick={() => {
                if (!deleteTarget) {
                  return
                }
                void onDeleteGroup(deleteTarget.id).then((ok) => {
                  if (ok) {
                    setDeleteTarget(null)
                  }
                })
              }}
            >
              {deleteTarget?.id.startsWith('auto/')
                ? t('settings.magpie.groups.hideButton', 'Hide')
                : t('settings.magpie.groups.removeButton', 'Remove')}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </SettingsGroup>
  )
}
