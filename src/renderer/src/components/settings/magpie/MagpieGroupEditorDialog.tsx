import { useEffect, useState } from 'react'
import { useTranslate } from '@/i18n/use-translate'
import {
  MAGPIE_GROUP_ROUTING_STRATEGIES,
  MAGPIE_GROUP_STAYS_MODES,
  type MagpieGroupRuleAddInput,
  type MagpieModelSummary,
  type MagpieRoutingGroup,
  type MagpieRoutingGroupDetail
} from '../../../../../shared/magpie/magpie-types'
import { Button } from '../../ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle
} from '../../ui/dialog'
import { Input } from '../../ui/input'
import { Label } from '../../ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../../ui/select'
import { MagpieGroupMembersEditor } from './MagpieGroupMembersEditor'
import { MagpieGroupRulesEditor } from './MagpieGroupRulesEditor'

export type MagpieGroupEditorState =
  | { mode: 'closed' }
  | { mode: 'create' }
  | { mode: 'edit'; group: MagpieRoutingGroup }

type MagpieGroupEditorDialogProps = {
  state: MagpieGroupEditorState
  catalogModels: MagpieModelSummary[]
  busy: boolean
  onClose: () => void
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
  onAddRule: (input: MagpieGroupRuleAddInput) => Promise<MagpieRoutingGroupDetail | null>
  onDeleteRule: (groupId: string, index: number) => Promise<MagpieRoutingGroupDetail | null>
  onMoveRule: (
    groupId: string,
    from: number,
    to: number
  ) => Promise<MagpieRoutingGroupDetail | null>
}

export function MagpieGroupEditorDialog({
  state,
  catalogModels,
  busy,
  onClose,
  onFetchDetail,
  onCreateGroup,
  onUpdateGroup,
  onAddRule,
  onDeleteRule,
  onMoveRule
}: MagpieGroupEditorDialogProps): React.JSX.Element {
  const t = useTranslate()
  const isOpen = state.mode !== 'closed'
  const isEdit = state.mode === 'edit'
  const editGroupId = state.mode === 'edit' ? state.group.id : null

  const [name, setName] = useState('')
  const [strategy, setStrategy] = useState('smart')
  const [stays, setStays] = useState('auto')
  const [note, setNote] = useState('')
  const [members, setMembers] = useState<string[]>([])
  const [detail, setDetail] = useState<MagpieRoutingGroupDetail | null>(null)
  const [detailLoading, setDetailLoading] = useState(false)
  const [detailError, setDetailError] = useState<string | null>(null)
  const [validationError, setValidationError] = useState<string | null>(null)

  useEffect(() => {
    if (state.mode === 'closed') {
      return
    }
    setValidationError(null)
    setDetailError(null)
    if (state.mode === 'create') {
      setName('')
      setStrategy('smart')
      setStays('auto')
      setNote('')
      setMembers([])
      setDetail(null)
      return
    }
    const group = state.group
    setName(group.name)
    setStrategy(group.strategy ?? 'smart')
    setStays('auto')
    setNote('')
    setMembers(group.members.map((m) => m.id))
    setDetail(null)
    setDetailLoading(true)

    let cancelled = false
    void onFetchDetail(group.id)
      .then((loaded) => {
        if (cancelled) {
          return
        }
        setDetail(loaded)
        setName(loaded.name || group.name)
        setStrategy(loaded.strategy ?? 'smart')
        setStays(loaded.stays ?? 'auto')
        setNote(loaded.note ?? '')
        if (loaded.members.length > 0) {
          setMembers(loaded.members.map((m) => m.id))
        }
      })
      .catch((cause: unknown) => {
        if (!cancelled) {
          setDetailError(cause instanceof Error ? cause.message : String(cause))
        }
      })
      .finally(() => {
        if (!cancelled) {
          setDetailLoading(false)
        }
      })
    return () => {
      cancelled = true
    }
  }, [onFetchDetail, state])

  const handleSubmit = (event: React.FormEvent): void => {
    event.preventDefault()
    setValidationError(null)
    if (name.trim().length === 0) {
      setValidationError(t('settings.magpie.groups.nameRequired', 'Group name is required.'))
      return
    }
    if (members.length === 0) {
      setValidationError(
        t('settings.magpie.groups.membersRequired', 'Add at least one member model.')
      )
      return
    }
    if (!isEdit) {
      void onCreateGroup({
        name: name.trim(),
        models: members,
        routing: strategy,
        stays
      }).then((ok) => {
        if (ok) {
          onClose()
        }
      })
      return
    }
    if (!editGroupId) {
      return
    }
    void onUpdateGroup({
      id: editGroupId,
      name: name.trim(),
      models: members,
      routing: strategy,
      stays,
      note: note.trim()
    }).then((ok) => {
      if (ok) {
        onClose()
      }
    })
  }

  return (
    <Dialog
      open={isOpen}
      onOpenChange={(open) => {
        if (!open) {
          onClose()
        }
      }}
    >
      <DialogContent size="list" scrollable busy={busy} showCloseButton={false}>
        <DialogHeader>
          <DialogTitle>
            {isEdit
              ? t('settings.magpie.groups.editTitle', 'Edit routing group')
              : t('settings.magpie.groups.createTitle', 'New routing group')}
          </DialogTitle>
          <DialogDescription>
            {isEdit && editGroupId
              ? editGroupId
              : t(
                  'settings.magpie.groups.createDescription',
                  'Combine multiple models into one group/<id> alias with failover, routing strategy, and rules.'
                )}
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit} className="space-y-3 text-xs">
          {detailLoading ? (
            <p className="text-muted-foreground">
              {t('settings.magpie.groups.loadingDetail', 'Loading group settings...')}
            </p>
          ) : null}
          {detailError ? (
            <p role="alert" className="text-destructive">
              {detailError}
            </p>
          ) : null}

          <div className="space-y-1">
            <Label htmlFor="magpie-group-name">
              {t('settings.magpie.groups.nameLabel', 'Group name')}
            </Label>
            <Input
              id="magpie-group-name"
              density="compact"
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder={t('settings.magpie.groups.namePlaceholder', 'Opus anywhere')}
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1">
              <Label>{t('settings.magpie.groups.strategyLabel', 'Routing strategy')}</Label>
              <Select value={strategy} onValueChange={setStrategy}>
                <SelectTrigger size="sm" className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {MAGPIE_GROUP_ROUTING_STRATEGIES.map((opt) => (
                    <SelectItem key={opt} value={opt}>
                      {opt}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1">
              <Label>{t('settings.magpie.groups.staysLabel', 'Stickiness (stays)')}</Label>
              <Select value={stays} onValueChange={setStays}>
                <SelectTrigger size="sm" className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {MAGPIE_GROUP_STAYS_MODES.map((opt) => (
                    <SelectItem key={opt} value={opt}>
                      {opt}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          </div>

          {isEdit ? (
            <div className="space-y-1">
              <Label htmlFor="magpie-group-note">
                {t('settings.magpie.groups.noteLabel', 'Note (optional)')}
              </Label>
              <Input
                id="magpie-group-note"
                density="compact"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder={t('settings.magpie.groups.notePlaceholder', 'Short description...')}
              />
            </div>
          ) : null}

          <MagpieGroupMembersEditor
            members={members}
            catalogModels={catalogModels}
            onChange={setMembers}
          />

          {isEdit && editGroupId ? (
            <MagpieGroupRulesEditor
              groupId={editGroupId}
              memberIds={members}
              rules={detail?.rules ?? []}
              busy={busy}
              onAddRule={onAddRule}
              onDeleteRule={onDeleteRule}
              onMoveRule={onMoveRule}
              onDetailUpdated={(updated) => setDetail(updated)}
            />
          ) : null}

          {validationError ? (
            <p role="alert" className="text-destructive">
              {validationError}
            </p>
          ) : null}

          <DialogFooter>
            <Button type="button" variant="ghost" size="sm" disabled={busy} onClick={onClose}>
              {t('components.ui.dialog.cancel', 'Cancel')}
            </Button>
            <Button type="submit" size="sm" disabled={busy}>
              {busy
                ? t('settings.magpie.groups.saving', 'Saving...')
                : isEdit
                  ? t('settings.magpie.groups.saveButton', 'Save group')
                  : t('settings.magpie.groups.createSubmit', 'Create group')}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
