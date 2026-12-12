import { useState } from 'react'
import { ArrowDown, ArrowUp, Plus, Trash2 } from 'lucide-react'
import { useTranslate } from '@/i18n/use-translate'
import type {
  MagpieGroupRuleAddInput,
  MagpieRoutingGroupDetail,
  MagpieRoutingGroupRule
} from '../../../../../shared/magpie/magpie-types'
import { Button } from '../../ui/button'
import { Checkbox } from '../../ui/checkbox'
import { Input } from '../../ui/input'
import { Label } from '../../ui/label'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '../../ui/select'

type MagpieGroupRulesEditorProps = {
  groupId: string
  memberIds: string[]
  rules: MagpieRoutingGroupRule[]
  busy: boolean
  onAddRule: (input: MagpieGroupRuleAddInput) => Promise<MagpieRoutingGroupDetail | null>
  onDeleteRule: (groupId: string, index: number) => Promise<MagpieRoutingGroupDetail | null>
  onMoveRule: (
    groupId: string,
    from: number,
    to: number
  ) => Promise<MagpieRoutingGroupDetail | null>
  onDetailUpdated: (detail: MagpieRoutingGroupDetail) => void
}

const RULE_EFFORT_OPTIONS = ['none', 'on', 'low', 'medium', 'high', 'xhigh', 'max'] as const

export function MagpieGroupRulesEditor({
  groupId,
  memberIds,
  rules,
  busy,
  onAddRule,
  onDeleteRule,
  onMoveRule,
  onDetailUpdated
}: MagpieGroupRulesEditorProps): React.JSX.Element {
  const t = useTranslate()
  const [adding, setAdding] = useState(false)
  const [targetModel, setTargetModel] = useState(memberIds[0] ?? '')
  const [tokens, setTokens] = useState('')
  const [effort, setEffort] = useState('none')
  const [agents, setAgents] = useState('')
  const [intent, setIntent] = useState('')
  const [time, setTime] = useState('')
  const [days, setDays] = useState('')
  const [images, setImages] = useState(false)
  const [compact, setCompact] = useState(false)

  const submitAddRule = (): void => {
    const models = targetModel
      .split(',')
      .map((item) => item.trim())
      .filter((item) => item.length > 0)
    if (models.length === 0) {
      return
    }
    const agentList = agents
      .split(',')
      .map((item) => item.trim())
      .filter((item) => item.length > 0)
    void onAddRule({
      groupId,
      useModels: models,
      ...(tokens.trim() ? { tokens: tokens.trim() } : {}),
      ...(effort !== 'none' ? { effort } : {}),
      ...(agentList.length > 0 ? { agents: agentList } : {}),
      ...(intent.trim() ? { intent: intent.trim() } : {}),
      ...(time.trim() ? { time: time.trim() } : {}),
      ...(days.trim() ? { days: days.trim() } : {}),
      ...(images ? { images: true } : {}),
      ...(compact ? { compact: true } : {})
    }).then((updated) => {
      if (updated) {
        onDetailUpdated(updated)
        setAdding(false)
        setTokens('')
        setEffort('none')
        setAgents('')
        setIntent('')
        setTime('')
        setDays('')
        setImages(false)
        setCompact(false)
      }
    })
  }

  return (
    <div className="space-y-2 border-t border-border/60 pt-3">
      <div className="flex items-center justify-between gap-2">
        <span className="font-medium">
          {t('settings.magpie.groups.rulesTitle', 'Routing rules')}
        </span>
        <Button
          type="button"
          size="xs"
          variant="outline"
          disabled={busy}
          onClick={() => {
            if (!adding && !targetModel && memberIds[0]) {
              setTargetModel(memberIds[0])
            }
            setAdding((prev) => !prev)
          }}
        >
          <Plus className="size-3" />
          {t('settings.magpie.groups.addRuleButton', 'Add rule')}
        </Button>
      </div>

      {rules.length === 0 ? (
        <p className="text-muted-foreground">
          {t('settings.magpie.groups.noRules', 'No rules configured on this group.')}
        </p>
      ) : (
        <div className="divide-y divide-border/50 rounded-lg border border-border/60 bg-background/40 px-2.5">
          {rules.map((rule, idx) => (
            <div key={`${rule.index}:${rule.summary}`} className="flex items-center gap-2 py-1.5">
              <span className="font-mono text-2xs text-muted-foreground">{rule.index}.</span>
              <span className="min-w-0 flex-1 break-words font-mono text-2xs">{rule.summary}</span>
              <div className="flex shrink-0 items-center gap-0.5">
                <Button
                  type="button"
                  size="icon-xs"
                  variant="ghost"
                  disabled={busy || idx === 0}
                  aria-label={t('settings.magpie.groups.moveRuleUp', 'Move rule up')}
                  onClick={() => {
                    void onMoveRule(groupId, rule.index, rule.index - 1).then((updated) => {
                      if (updated) {
                        onDetailUpdated(updated)
                      }
                    })
                  }}
                >
                  <ArrowUp className="size-3" />
                </Button>
                <Button
                  type="button"
                  size="icon-xs"
                  variant="ghost"
                  disabled={busy || idx === rules.length - 1}
                  aria-label={t('settings.magpie.groups.moveRuleDown', 'Move rule down')}
                  onClick={() => {
                    void onMoveRule(groupId, rule.index, rule.index + 1).then((updated) => {
                      if (updated) {
                        onDetailUpdated(updated)
                      }
                    })
                  }}
                >
                  <ArrowDown className="size-3" />
                </Button>
                <Button
                  type="button"
                  size="icon-xs"
                  variant="ghost"
                  disabled={busy}
                  aria-label={t('settings.magpie.groups.deleteRule', 'Delete rule')}
                  onClick={() => {
                    void onDeleteRule(groupId, rule.index).then((updated) => {
                      if (updated) {
                        onDetailUpdated(updated)
                      }
                    })
                  }}
                >
                  <Trash2 className="size-3" />
                </Button>
              </div>
            </div>
          ))}
        </div>
      )}

      {adding ? (
        <div className="space-y-2.5 rounded-lg border border-border/60 bg-muted/20 p-3">
          <div className="space-y-1">
            <Label htmlFor="magpie-rule-use">
              {t('settings.magpie.groups.ruleUseModel', 'Route to model(s)')}
            </Label>
            {memberIds.length > 0 ? (
              <Select value={targetModel} onValueChange={setTargetModel}>
                <SelectTrigger size="sm" className="w-full">
                  <SelectValue
                    placeholder={t('settings.magpie.groups.pickMember', 'Choose a member...')}
                  />
                </SelectTrigger>
                <SelectContent>
                  {memberIds.map((memberId) => (
                    <SelectItem key={memberId} value={memberId}>
                      {memberId}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            ) : null}
            <Input
              id="magpie-rule-use"
              density="compact"
              value={targetModel}
              onChange={(e) => setTargetModel(e.target.value)}
              placeholder={t('settings.magpie.groups.ruleUsePlaceholder', 'provider/model')}
            />
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div className="space-y-1">
              <Label htmlFor="magpie-rule-tokens">
                {t('settings.magpie.groups.ruleTokens', 'Min tokens (optional)')}
              </Label>
              <Input
                id="magpie-rule-tokens"
                density="compact"
                value={tokens}
                onChange={(e) => setTokens(e.target.value)}
                placeholder={t('settings.magpie.groups.ruleTokensPlaceholder', '200k')}
              />
            </div>
            <div className="space-y-1">
              <Label>{t('settings.magpie.groups.ruleEffort', 'Min effort')}</Label>
              <Select value={effort} onValueChange={setEffort}>
                <SelectTrigger size="sm" className="w-full">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {RULE_EFFORT_OPTIONS.map((opt) => (
                    <SelectItem key={opt} value={opt}>
                      {opt === 'none' ? t('settings.magpie.groups.ruleAnyEffort', 'Any') : opt}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1">
              <Label htmlFor="magpie-rule-agents">
                {t('settings.magpie.groups.ruleAgents', 'Agents (optional)')}
              </Label>
              <Input
                id="magpie-rule-agents"
                density="compact"
                value={agents}
                onChange={(e) => setAgents(e.target.value)}
                placeholder={t('settings.magpie.groups.ruleAgentsPlaceholder', 'claude,codex')}
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="magpie-rule-time">
                {t('settings.magpie.groups.ruleTime', 'Time window')}
              </Label>
              <Input
                id="magpie-rule-time"
                density="compact"
                value={time}
                onChange={(e) => setTime(e.target.value)}
                placeholder="09:00-18:00"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div className="space-y-1">
              <Label htmlFor="magpie-rule-days">
                {t('settings.magpie.groups.ruleDays', 'Days')}
              </Label>
              <Input
                id="magpie-rule-days"
                density="compact"
                value={days}
                onChange={(e) => setDays(e.target.value)}
                placeholder={t('settings.magpie.groups.ruleDaysPlaceholder', 'mon-fri')}
              />
            </div>
            <div className="space-y-1">
              <Label htmlFor="magpie-rule-intent">
                {t('settings.magpie.groups.ruleIntent', 'Intent')}
              </Label>
              <Input
                id="magpie-rule-intent"
                density="compact"
                value={intent}
                onChange={(e) => setIntent(e.target.value)}
                placeholder={t(
                  'settings.magpie.groups.ruleIntentPlaceholder',
                  'a hard debugging task'
                )}
              />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-4">
            <label className="flex items-center gap-1.5">
              <Checkbox
                checked={images}
                onCheckedChange={(checked) => setImages(checked === true)}
              />
              <span>{t('settings.magpie.groups.ruleImages', 'Has images')}</span>
            </label>
            <label className="flex items-center gap-1.5">
              <Checkbox
                checked={compact}
                onCheckedChange={(checked) => setCompact(checked === true)}
              />
              <span>{t('settings.magpie.groups.ruleCompact', 'Compacting')}</span>
            </label>
          </div>

          <div className="flex justify-end gap-2">
            <Button
              type="button"
              size="xs"
              variant="ghost"
              disabled={busy}
              onClick={() => setAdding(false)}
            >
              {t('components.ui.dialog.cancel', 'Cancel')}
            </Button>
            <Button
              type="button"
              size="xs"
              disabled={busy || targetModel.trim().length === 0}
              onClick={submitAddRule}
            >
              {t('settings.magpie.groups.ruleSubmit', 'Add rule')}
            </Button>
          </div>
        </div>
      ) : null}
    </div>
  )
}
