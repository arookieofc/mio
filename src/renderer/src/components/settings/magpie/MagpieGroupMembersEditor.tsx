import { useState } from 'react'
import { ArrowDown, ArrowUp, Plus, X } from 'lucide-react'
import { useTranslate } from '@/i18n/use-translate'
import type { MagpieModelSummary } from '../../../../../shared/magpie/magpie-types'
import { Button } from '../../ui/button'
import { Input } from '../../ui/input'
import { Label } from '../../ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../../ui/select'

type MagpieGroupMembersEditorProps = {
  members: string[]
  catalogModels: MagpieModelSummary[]
  onChange: (members: string[]) => void
}

export function MagpieGroupMembersEditor({
  members,
  catalogModels,
  onChange
}: MagpieGroupMembersEditorProps): React.JSX.Element {
  const t = useTranslate()
  const [memberInput, setMemberInput] = useState('')

  const appendMember = (value: string): void => {
    const trimmed = value.trim()
    if (!trimmed || members.includes(trimmed)) {
      return
    }
    onChange([...members, trimmed])
    setMemberInput('')
  }

  const moveMember = (index: number, delta: -1 | 1): void => {
    const target = index + delta
    if (target < 0 || target >= members.length) {
      return
    }
    const next = [...members]
    const [item] = next.splice(index, 1)
    next.splice(target, 0, item)
    onChange(next)
  }

  const availableCatalogModels = catalogModels.filter(
    (model) =>
      !model.id.startsWith('group/') && !model.id.startsWith('auto/') && !members.includes(model.id)
  )

  return (
    <div className="space-y-1.5">
      <Label>{t('settings.magpie.groups.membersLabel', 'Member models')}</Label>
      {availableCatalogModels.length > 0 ? (
        <Select value="" onValueChange={appendMember}>
          <SelectTrigger size="sm" className="w-full">
            <SelectValue
              placeholder={t(
                'settings.magpie.groups.addFromCatalog',
                'Add model from gateway catalog...'
              )}
            />
          </SelectTrigger>
          <SelectContent>
            {availableCatalogModels.map((model) => (
              <SelectItem key={model.id} value={model.id}>
                {model.id}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
      ) : null}
      <div className="flex items-center gap-2">
        <Input
          density="compact"
          value={memberInput}
          onChange={(e) => setMemberInput(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') {
              e.preventDefault()
              appendMember(memberInput)
            }
          }}
          placeholder={t(
            'settings.magpie.groups.memberPlaceholder',
            'provider/model or provider/model:high'
          )}
        />
        <Button
          type="button"
          size="sm"
          variant="outline"
          disabled={memberInput.trim().length === 0}
          onClick={() => appendMember(memberInput)}
        >
          <Plus className="size-3.5" />
          {t('settings.magpie.groups.addMember', 'Add')}
        </Button>
      </div>
      {members.length > 0 ? (
        <div className="divide-y divide-border/50 rounded-lg border border-border/60 bg-background/40 px-2.5">
          {members.map((memberId, index) => (
            <div key={memberId} className="flex items-center justify-between gap-2 py-1">
              <span className="truncate font-mono text-2xs">
                {index + 1}. {memberId}
              </span>
              <div className="flex shrink-0 items-center gap-0.5">
                <Button
                  type="button"
                  size="icon-xs"
                  variant="ghost"
                  disabled={index === 0}
                  onClick={() => moveMember(index, -1)}
                >
                  <ArrowUp className="size-3" />
                </Button>
                <Button
                  type="button"
                  size="icon-xs"
                  variant="ghost"
                  disabled={index === members.length - 1}
                  onClick={() => moveMember(index, 1)}
                >
                  <ArrowDown className="size-3" />
                </Button>
                <Button
                  type="button"
                  size="icon-xs"
                  variant="ghost"
                  onClick={() => onChange(members.filter((candidate) => candidate !== memberId))}
                >
                  <X className="size-3" />
                </Button>
              </div>
            </div>
          ))}
        </div>
      ) : null}
    </div>
  )
}
